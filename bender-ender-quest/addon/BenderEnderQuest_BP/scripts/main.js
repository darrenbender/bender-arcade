// Bender Ender Quest: build challenges in creative, then fight them in survival, together.
// Each challenge won puts an Eye of Ender in its reward chest. 12 eyes open the End.
//
// Challenge 1 is the Warden Arena (challenges/warden_arena.js). All the numbers and kits
// are in config.js. To add more challenges, see challenges/index.js.
//
// The battle never changes the vanilla Warden: only its starting health (config.js).

import {
  system,
  world,
  BlockPermutation,
  CommandPermissionLevel,
  CustomCommandStatus,
  GameMode,
  ItemStack,
  MolangVariableMap,
} from "@minecraft/server";
import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";
import { QUEST } from "./config.js";
import { CHALLENGES, MARKER_IDS, challengeOf, markerOf } from "./challenges/index.js";
import {
  award,
  changes,
  countdownAt,
  eyesText,
  goalsText,
  healthText,
  newBattle,
  playerDown,
  playerLeft,
  playerUp,
  questDone,
  readProgress,
} from "./quest.js";

const PACK_VERSION = "1.0.0";
const BOOK = "bender:challenge_book";
const PROGRESS_KEY = "bender:quest_progress";
const BATTLE_KEY = "bender:quest_battle"; // the battle that's on (so it can be tidied up after a restart)
const WELCOME_KEY = "bender:quest_welcomed";
const RESTORE_KEY = "bender:quest_restore"; // a player's game mode and spawn point from before the battle
const markersKey = (c) => `bender:quest_${c.id}_markers`;
const doneKey = (c) => `bender:quest_${c.id}_done`;
const ICON = (name) => `textures/ui/bender_quest/${name}`;
const GOLD = { red: 1, green: 0.82, blue: 0.25 };
const GREEN = { red: 0.35, green: 1, blue: 0.45 };
const BURSTS = [
  { red: 1, green: 0.3, blue: 0.3 },
  { red: 0.3, green: 0.7, blue: 1 },
  { red: 1, green: 0.85, blue: 0.2 },
  { red: 0.4, green: 1, blue: 0.5 },
  { red: 0.85, green: 0.4, blue: 1 },
];

const results = new Map(); // challenge id -> the last check
const checking = new Map(); // challenge id -> { due, running, lastRun, waiters }
const lastTap = new Map();
let battle; // the battle that's on right now

// ------------------------------------------------------------ helpers

function actionBar(player, message) {
  try {
    player.onScreenDisplay.setActionBar(message);
  } catch {
    // Not important if this fails.
  }
}

function title(player, main, sub, stay = 50) {
  try {
    player.onScreenDisplay.setTitle(main, { subtitle: sub, fadeInDuration: 5, stayDuration: stay, fadeOutDuration: 15 });
  } catch {
    // Titles are a bonus.
  }
}

function soundAt(dimension, location, id, volume = 1, pitch = 1) {
  try {
    dimension.playSound(id, location, { volume, pitch });
  } catch {
    // Missing sound: carry on silently.
  }
}

function sound(entity, id, volume = 1, pitch = 1) {
  soundAt(entity.dimension, entity.location, id, volume, pitch);
}

function particle(dimension, id, location, color, size = 0.12) {
  try {
    const vars = new MolangVariableMap();
    vars.setColorRGB("variable.color", color);
    vars.setFloat("variable.size", size);
    dimension.spawnParticle(id, location, vars);
  } catch {
    // Skip a sparkle that can't spawn.
  }
}

function sparkle(player, color = GREEN) {
  const { x, y, z } = player.location;
  particle(player.dimension, "bender:quest_burst", { x, y: y + 2.2, z }, color);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    particle(player.dimension, "bender:quest_dot", { x: x + Math.cos(a), y: y + 0.4 + (i % 3) * 0.5, z: z + Math.sin(a) }, color);
  }
}

function addEffect(entity, effect, ticks, amplifier = 0) {
  try {
    entity.addEffect(effect, ticks, { amplifier, showParticles: false });
  } catch {
    // Not every entity can have effects.
  }
}

function hasFamily(entity, family) {
  try {
    return entity.matches({ families: [family] });
  } catch {
    return false;
  }
}

function giveOrDrop(player, item) {
  const leftover = player.getComponent("minecraft:inventory")?.container?.addItem(item);
  if (leftover) player.dimension.spawnItem(leftover, player.location);
}

/** Taps can arrive twice: only count one every few ticks. */
function freshTap(player) {
  const now = system.currentTick;
  if (now - (lastTap.get(player.id) ?? -100) < 6) return false;
  lastTap.set(player.id, now);
  return true;
}

function readJSON(text, fallback) {
  try {
    return text === undefined ? fallback : JSON.parse(String(text));
  } catch {
    return fallback;
  }
}

function dimensionOf(id) {
  try {
    return world.getDimension(id);
  } catch {
    return world.getDimension("overworld");
  }
}

function progress() {
  return readProgress(/** @type {string | undefined} */ (world.getDynamicProperty(PROGRESS_KEY)));
}

/** Show a form, waiting a moment if the player is busy (say, in their inventory). */
function show(player, form, tries = 0) {
  return form
    .show(player)
    .then((res) => {
      if (res.canceled && res.cancelationReason === FormCancelationReason.UserBusy && tries < 10) {
        return new Promise((done) => system.runTimeout(() => done(show(player, form, tries + 1)), 20));
      }
      return res;
    })
    .catch(() => ({ canceled: true, selection: undefined }));
}

// ------------------------------------------------------------ marker blocks

/** Where a challenge's marker blocks are: { center, towers: [], gate }, each with dim, x, y, z. */
function loadMarkers(c) {
  const m = readJSON(world.getDynamicProperty(markersKey(c)), {});
  for (const role of new Set(c.markers.map((x) => x.role))) {
    if (c.markers.find((x) => x.role === role).max > 1) m[role] = Array.isArray(m[role]) ? m[role] : [];
  }
  return m;
}

function saveMarkers(c, m) {
  world.setDynamicProperty(markersKey(c), JSON.stringify(m));
}

const samePos = (a, b) => a && b && a.dim === b.dim && a.x === b.x && a.y === b.y && a.z === b.z;

world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
  const id = block.typeId;
  if (MARKER_IDS.has(id)) placeMarker(player, block, id);
  nudgeChecks(block);
});

world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation }) => {
  const id = brokenBlockPermutation.type.id;
  const c = challengeOf(id);
  const mk = markerOf(id);
  if (c && mk) {
    const role = mk.role;
    const m = loadMarkers(c);
    const pos = { dim: block.dimension.id, x: block.x, y: block.y, z: block.z };
    if (Array.isArray(m[role])) m[role] = m[role].filter((p) => !samePos(p, pos));
    else if (samePos(m[role], pos)) delete m[role];
    saveMarkers(c, m);
    actionBar(player, `§7${mk.name} picked up.`);
  }
  nudgeChecks(block);
});

function placeMarker(player, block, id) {
  const c = challengeOf(id);
  const mk = markerOf(id);
  if (!c || !mk) return;
  const m = loadMarkers(c);
  const pos = { dim: block.dimension.id, x: block.x, y: block.y, z: block.z };
  const list = Array.isArray(m[mk.role]) ? m[mk.role] : m[mk.role] ? [m[mk.role]] : [];
  // forget markers that aren't there any more (blown up, pushed...)
  const real = list.filter((p) => {
    try {
      const b = dimensionOf(p.dim).getBlock(p);
      return !b || b.typeId === id;
    } catch {
      return true;
    }
  });
  if (real.length >= mk.max) {
    // one too many: take it back
    try {
      block.setPermutation(BlockPermutation.resolve("minecraft:air"));
    } catch {
      // Leave it.
    }
    if (player.getGameMode() !== GameMode.Creative) giveOrDrop(player, new ItemStack(id, 1));
    title(player, "§eAlready placed!", mk.max > 1 ? `§7You have ${mk.max} ${mk.name}s. Break one to move it.` : `§7Break the old ${mk.name} to move it.`);
    sound(player, "note.bass", 1, 0.8);
    return;
  }
  real.push(pos);
  if (mk.max > 1) m[mk.role] = real;
  else m[mk.role] = pos;
  saveMarkers(c, m);
  title(player, `§b${mk.name}`, mk.max > 1 ? `§7${real.length} of ${mk.max} placed` : "§7Placed!", 30);
  sound(player, "random.orb", 1, 1.4);
  sparkle(player, { red: 0.4, green: 0.8, blue: 1 });
  schedule(c, 10);
}

// ------------------------------------------------------------ checking the build

function stateOf(c) {
  let s = checking.get(c.id);
  if (!s) {
    s = { due: undefined, running: false, lastRun: -10000, waiters: [] };
    checking.set(c.id, s);
  }
  return s;
}

function schedule(c, delay) {
  const s = stateOf(c);
  const at = system.currentTick + delay;
  if (s.due === undefined || at < s.due) s.due = at;
}

/** A block was placed or broken: re-check any challenge it's close to (after a moment). */
function nudgeChecks(block) {
  for (const c of CHALLENGES) {
    const m = loadMarkers(c);
    const near = c.battle.checking.nearDistance;
    const all = [m.center, m.gate, ...(m.towers ?? [])].filter(Boolean);
    if (all.some((p) => p.dim === block.dimension.id && Math.hypot(p.x - block.x, p.z - block.z) <= near)) {
      schedule(c, c.battle.checking.delayAfterBuild);
    }
  }
}

/** Check a challenge now. Resolves with the result (the old one if the area isn't loaded). */
function checkNow(c) {
  const s = stateOf(c);
  return new Promise((done) => {
    s.waiters.push(done);
    s.due = system.currentTick;
  });
}

function startCheck(c) {
  const s = stateOf(c);
  s.due = undefined;
  s.running = true;
  s.lastRun = system.currentTick;
  const m = loadMarkers(c);
  const dimId = m.center?.dim ?? m.gate?.dim ?? m.towers?.[0]?.dim ?? "minecraft:overworld";
  const dim = dimensionOf(dimId);
  const here = (p) => p && p.dim === dimId;
  const markers = { center: here(m.center) ? m.center : undefined, gate: here(m.gate) ? m.gate : undefined, towers: (m.towers ?? []).filter(here) };
  const { min, max } = dim.heightRange;
  const reader = {
    block(x, y, z) {
      if (y < min) return "minecraft:bedrock";
      if (y >= max) return "minecraft:air";
      try {
        return dim.getBlock({ x, y, z })?.typeId;
      } catch {
        return undefined;
      }
    },
    top(x, z) {
      try {
        return dim.getTopmostBlock({ x, z })?.y;
      } catch {
        return undefined;
      }
    },
  };
  const finish = (r) => {
    s.running = false;
    if (r?.loaded) {
      r.dim = dimId;
      r.markers = markers;
      results.set(c.id, r);
      celebrate(c, r);
    }
    const waiters = s.waiters.splice(0);
    for (const w of waiters) w(results.get(c.id));
  };
  system.runJob(
    (function* () {
      let r;
      try {
        r = yield* c.check(reader, markers);
      } catch {
        r = undefined;
      }
      finish(r);
    })(),
  );
}

function playersNear(c, r) {
  const center = r?.markers?.center ?? loadMarkers(c).center;
  const all = world.getAllPlayers();
  if (!center) return all;
  const near = all.filter((p) => p.dimension.id === center.dim && Math.hypot(p.location.x - center.x, p.location.z - center.z) <= c.battle.checking.nearDistance);
  return near.length ? near : all;
}

/** Ticks and unticks: a title, a sound and sparkles for each goal that just got done. */
function celebrate(c, r) {
  const before = readJSON(world.getDynamicProperty(doneKey(c)), []);
  const ch = changes(before, r.goals);
  if (!ch.done.length && !ch.undone.length) return;
  world.setDynamicProperty(doneKey(c), JSON.stringify(ch.now));
  const wasComplete = before.length === r.total;
  const who = playersNear(c, r);
  for (const player of who) {
    if (r.complete && !wasComplete) {
      title(player, "§6§lARENA COMPLETE!", "§eInvite Dad to join for the battle!", 100);
      sound(player, "random.totem", 0.8, 1.1);
      sparkle(player, GOLD);
      player.sendMessage(`§6§lARENA COMPLETE!§r All ${r.total} goals are done. §eInvite Dad to join for the battle!§r Then tap the §bChallenge Book§r and press §cStart the Battle§r.`);
      continue;
    }
    if (ch.done.length) {
      const g = ch.done[0];
      title(player, `§a${g.title}: done!`, `§7${goalsText(r)}`, 40);
      sound(player, "random.levelup", 1, 1.2);
      sparkle(player);
      for (const extra of ch.done.slice(1)) player.sendMessage(`§a${extra.title}: done!`);
    }
    for (const g of ch.undone) {
      player.sendMessage(`§eOh no! §f${g.title}§e isn't done any more: ${g.text}`);
      actionBar(player, `§e${g.title} needs fixing: ${g.text}`);
    }
    if (ch.undone.length && !ch.done.length) sound(player, "note.bass", 1, 0.7);
  }
}

// check when it's due, and now and then while someone is near the arena
system.runInterval(() => {
  const now = system.currentTick;
  for (const c of CHALLENGES) {
    const s = stateOf(c);
    if (s.running || battle) continue;
    if (s.due !== undefined && now >= s.due) {
      startCheck(c);
      continue;
    }
    const m = loadMarkers(c);
    if (!m.center && !m.gate && !(m.towers ?? []).length) continue;
    if (now - s.lastRun >= c.battle.checking.every && playersNear(c).some((p) => m.center && Math.hypot(p.location.x - m.center.x, p.location.z - m.center.z) <= c.battle.checking.nearDistance)) {
      startCheck(c);
    }
  }
}, 5);

// ------------------------------------------------------------ the Challenge Book

function currentChallenge() {
  const p = progress();
  return CHALLENGES.find((c) => !p.completed.includes(c.id)) ?? CHALLENGES[CHALLENGES.length - 1];
}

async function openBook(player, c = currentChallenge()) {
  if (!player.isValid) return;
  actionBar(player, "§7Checking your build...");
  const r = battle ? results.get(c.id) : await checkNow(c);
  if (!player.isValid) return;
  const p = progress();
  /** @type {[string, string | undefined, () => void][]} */
  const buttons = [];
  if (r) {
    for (const g of r.goals) {
      buttons.push([`${g.done ? "§2" : "§4"}${g.title}\n§8${g.text}`, ICON(g.done ? "done" : "todo"), () => hint(player, c, g)]);
    }
  } else {
    buttons.push(["§0Start building!\n§8Place the Arena Center", ICON("todo"), () => howToPlay(player, c)]);
  }
  if (battle) {
    const me = battle.players[player.id];
    if (!me) buttons.push(["§c§lJoin the battle!", ICON("battle"), () => joinBattle(player)]);
    else if (!me.down) buttons.push(["§c§lJump back in!\n§8To the top of a tower", ICON("battle"), () => jumpIn(player)]);
    buttons.push(["§8Stop the battle", ICON("todo"), () => stopBattle(player)]);
  } else if (r?.complete) {
    buttons.push(["§c§lStart the Battle!", ICON("battle"), () => confirmBattle(player, c)]);
  } else {
    buttons.push([`§8Start the Battle\n§8Finish all the goals first`, ICON("locked"), () => title(player, "§eNot yet!", `§7${goalsText(r)} done`)]);
  }
  buttons.push(["Get the Challenge Kit", ICON("kit"), () => giveKit(player, c)]);
  buttons.push(["How to play", ICON("help"), () => howToPlay(player, c)]);
  const body = [`§lChallenge ${c.number}: ${c.name}§r`, r ? goalsText(r) : "Goals: 0 so far", `§d${eyesText(p)}`].join("\n");
  const form = new ActionFormData().title("§lEnder Quest").body(body);
  for (const [label, icon] of buttons) form.button(label, icon);
  const res = await show(player, form);
  if (res.canceled || res.selection === undefined) return;
  buttons[res.selection]?.[2]();
}

function hint(player, c, g) {
  const form = new ActionFormData()
    .title(`§l${g.title}`)
    .body(`${g.done ? "§2Done!§r" : "§4Not done yet.§r"}\n\n${g.text}\n\n${g.hint}`)
    .button("Back to the list", ICON("help"))
    .button("OK!", ICON("done"));
  show(player, form).then((res) => {
    if (!res.canceled && res.selection === 0) openBook(player, c);
  }).catch(() => {});
}

function howToPlay(player, c) {
  const form = new ActionFormData().title("§lHow to play").body([...c.howTo, "", "§7Tap the Challenge Book any time to see your goals."].join("\n")).button("Got it!", ICON("done"));
  show(player, form).catch(() => {});
}

function giveKit(player, c) {
  for (const k of c.buildKit) {
    try {
      const item = new ItemStack(k.item, k.count);
      const lore = LORE[k.item];
      if (lore) item.setLore(lore);
      giveOrDrop(player, item);
    } catch {
      // Not an item in this world.
    }
  }
  title(player, "§bChallenge Kit", "§7Place the blocks where things go");
  sound(player, "random.pop", 1, 1.2);
}

// ------------------------------------------------------------ the battle

function confirmBattle(player, c) {
  const form = new ActionFormData()
    .title("§l§cThe Warden Battle")
    .body("Everyone will switch to §lsurvival§r and go to the top of the towers.\n\nKeep moving! Grapple between the towers. The Warden's sonic boom goes through walls!")
    .button("§c§lFIGHT!", ICON("battle"))
    .button("Not yet", ICON("todo"));
  show(player, form).then((res) => {
    if (!res.canceled && res.selection === 0) startBattle(player, c);
  }).catch(() => {});
}

function topOf(dim, x, z) {
  try {
    const b = dim.getTopmostBlock({ x, z });
    return b ? b.y + 1 : 80;
  } catch {
    return 80;
  }
}

function towerTop(dim, r, i) {
  const t = r.info.towers[i % r.info.towers.length];
  return { x: t.x + 0.5, y: topOf(dim, t.x, t.z), z: t.z + 0.5 };
}

/** Remember a player's game mode and spawn point, so they get them back afterwards. */
function remember(player) {
  const spawn = player.getSpawnPoint();
  const data = { mode: player.getGameMode(), spawn: spawn ? { dim: spawn.dimension.id, x: spawn.x, y: spawn.y, z: spawn.z } : undefined };
  if (!player.getDynamicProperty(RESTORE_KEY)) player.setDynamicProperty(RESTORE_KEY, JSON.stringify(data));
  return data;
}

function restore(player) {
  const data = readJSON(player.getDynamicProperty(RESTORE_KEY), undefined);
  if (!data) return;
  try {
    if (Object.values(GameMode).includes(data.mode)) player.setGameMode(data.mode);
    player.setSpawnPoint(data.spawn ? { dimension: dimensionOf(data.spawn.dim), x: data.spawn.x, y: data.spawn.y, z: data.spawn.z } : undefined);
  } catch {
    // Try again next time they spawn.
    return;
  }
  player.setDynamicProperty(RESTORE_KEY, undefined);
}

function giveBattleKit(player) {
  const missing = new Set();
  for (const k of battle.c.battle.settings.kit) {
    try {
      giveOrDrop(player, new ItemStack(k.item, k.count));
    } catch {
      if (k.needs) missing.add(k.needs);
    }
  }
  for (const m of missing) player.sendMessage(`§eSwitch on §f${m}§e in this world's add-ons to get the grappling hook!`);
}

function arm(player, i) {
  const { dim, r } = battle;
  try {
    player.teleport(towerTop(dim, r, i), { dimension: dim });
    player.setGameMode(GameMode.Survival);
    player.setSpawnPoint({ dimension: dim, x: r.info.safe.x, y: topOf(dim, Math.floor(r.info.safe.x), Math.floor(r.info.safe.z)), z: r.info.safe.z });
    player.getComponent("minecraft:health")?.resetToMaxValue();
  } catch {
    // Carry on with the others.
  }
  addEffect(player, "saturation", 40, 4);
  giveBattleKit(player);
}

async function startBattle(player, c) {
  if (battle) {
    actionBar(player, "§eA battle is already on!");
    return;
  }
  const r = await checkNow(c);
  if (battle) return;
  if (!r?.complete) {
    title(player, "§eNot yet!", `§7Finish the arena first: ${goalsText(r)}`);
    return;
  }
  const dim = dimensionOf(r.dim);
  const everyone = world.getAllPlayers();
  const rules = world.gameRules;
  const keepBefore = rules.keepInventory;
  if (c.battle.settings.keepInventory) rules.keepInventory = true;
  battle = {
    // the countdown starts next tick, so "3" always shows
    ...newBattle(c.id, everyone.map((p) => ({ id: p.id, name: p.name, ...remember(p) })), system.currentTick + 1),
    c, r, dim, keepBefore, missingSince: undefined, lastHealth: undefined, maxHealth: undefined,
  };
  world.setDynamicProperty(BATTLE_KEY, JSON.stringify({ challengeId: c.id, keepBefore, players: everyone.map((p) => p.id) }));
  everyone.forEach((p, i) => arm(p, i));
  clearMonsters();
  for (const p of everyone) p.sendMessage("§c§lThe Warden Battle!§r Keep moving, and grapple between the towers. If you fall, run back in through the gate.");
}

function joinBattle(player) {
  if (!battle || battle.players[player.id]) return;
  battle.players[player.id] = { id: player.id, name: player.name, ...remember(player), down: false, left: false };
  arm(player, Object.keys(battle.players).length - 1);
  title(player, "§c§lJoin the fight!", "§7The Warden is in the arena");
}

function jumpIn(player) {
  if (!battle) return;
  try {
    player.teleport(towerTop(battle.dim, battle.r, Math.floor(Math.random() * 2)), { dimension: battle.dim });
  } catch {
    // Run in through the gate instead.
  }
}

function participants() {
  if (!battle) return [];
  return world.getAllPlayers().filter((p) => battle.players[p.id]);
}

function tellAll(main, sub, stay) {
  for (const p of participants()) title(p, main, sub, stay);
}

/** Just the Warden: any other monster in the arena vanishes in a puff. */
function clearMonsters() {
  if (!battle?.c.battle.settings.clearOtherMonsters) return;
  const { r, dim } = battle;
  const center = r.markers.center;
  let found = [];
  try {
    found = dim.getEntities({ location: { x: center.x + 0.5, y: r.info.floorY + 4, z: center.z + 0.5 }, maxDistance: r.info.radius + 4, families: ["monster"] });
  } catch {
    return;
  }
  for (const e of found) {
    if (e.id === battle.bossId || !e.typeId.startsWith("minecraft:") || e.typeId === battle.c.battle.boss) continue;
    try {
      particle(dim, "bender:quest_burst", e.location, { red: 0.6, green: 0.6, blue: 0.7 }, 0.08);
      e.remove();
    } catch {
      // It got away.
    }
  }
}

function spawnBoss(health) {
  const { r, dim, c } = battle;
  try {
    const boss = dim.spawnEntity(c.battle.boss, r.info.wardenSpawn);
    const hp = boss.getComponent("minecraft:health");
    const target = Math.min(health ?? c.battle.settings.wardenHealth, hp?.effectiveMax ?? Infinity);
    hp?.setCurrentValue(target);
    battle.bossId = boss.id;
    battle.maxHealth ??= target;
    battle.lastHealth = target;
    battle.missingSince = undefined;
    soundAt(dim, r.info.wardenSpawn, "mob.warden.emerge", 2, 1);
    return true;
  } catch {
    return false;
  }
}

system.runInterval(() => {
  if (!battle) return;
  const now = system.currentTick;
  const { c } = battle;
  if (battle.stage === "countdown") {
    const shown = countdownAt(now - battle.startTick, c.battle.settings.countdown);
    if (shown === "FIGHT") {
      tellAll("§c§lFIGHT!", `§7Here comes ${c.battle.bossName}!`, 30);
      for (const p of participants()) sound(p, "mob.warden.roar", 0.8, 1);
      battle.stage = "fight";
      if (!spawnBoss()) {
        tellAll("§eUh oh!", "§7The Warden couldn't get in. Try again!");
        endBattle();
      }
    } else if (shown) {
      tellAll(`§e§l${shown}`, "§7Get ready!", 15);
      for (const p of participants()) sound(p, "note.pling", 1, 0.8 + 0.2 * (c.battle.settings.countdown.length - Number(shown)));
    }
    return;
  }
  if (battle.stage !== "fight" || now % 10 !== 0) return;
  // the Warden: show its health; if it dug away, bring it back
  const boss = battle.bossId ? world.getEntity(battle.bossId) : undefined;
  if (boss?.isValid) {
    const hp = boss.getComponent("minecraft:health");
    if (hp) battle.lastHealth = hp.currentValue;
    for (const p of participants()) actionBar(p, healthText(battle.lastHealth, battle.maxHealth));
  } else {
    battle.missingSince ??= now;
    if (now - battle.missingSince >= c.battle.settings.wardenReturnsAfter && spawnBoss(battle.lastHealth)) {
      tellAll("§c§lThe Warden is back!", "§7It's coming through the gate", 40);
    }
  }
  if (now % 40 === 0) clearMonsters();
});

world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (!battle) return;
  if (deadEntity.id === battle.bossId && battle.stage === "fight") {
    victory();
    return;
  }
  if (deadEntity.typeId !== "minecraft:player" || !battle.players[deadEntity.id]) return;
  const who = battle.players[deadEntity.id];
  const what = playerDown(battle, deadEntity.id);
  if (what === "lost") lose();
  else if (what === "down") {
    for (const p of participants()) if (p.id !== deadEntity.id) actionBar(p, `§e${who.name} is down! Keep going, they'll be right back.`);
  }
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn && battle?.players[player.id]) {
    playerUp(battle, player.id);
    title(player, "§aYou're back!", "§7Run in through the gate, or use the Challenge Book", 40);
    try {
      if (player.getGameMode() !== GameMode.Survival) player.setGameMode(GameMode.Survival);
    } catch {
      // Fine.
    }
    return;
  }
  // after a battle: the old game mode and spawn point (if they missed getting them back)
  if (!battle?.players[player.id]) system.runTimeout(() => player.isValid && !battle?.players[player.id] && restore(player), 20);
  if (!initialSpawn) return;
  system.runTimeout(() => {
    if (player.isValid) player.sendMessage(`§7Bender Ender Quest §fv${PACK_VERSION}§7 is on. §d${eyesText(progress())}`);
  }, 40);
  if (player.getDynamicProperty(WELCOME_KEY)) return;
  player.setDynamicProperty(WELCOME_KEY, true);
  system.runTimeout(() => welcome(player), 60);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  lastTap.delete(playerId);
  if (battle && playerLeft(battle, playerId) === "lost") lose();
});

function fireworks(dim, center, floorY, radius, count) {
  for (let i = 0; i < count; i++) {
    system.runTimeout(() => {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * radius * 0.7;
      const at = { x: center.x + 0.5 + Math.cos(a) * d, y: floorY + 14 + Math.random() * 8, z: center.z + 0.5 + Math.sin(a) * d };
      soundAt(dim, at, "firework.launch", 2, 1);
      system.runTimeout(() => {
        particle(dim, "bender:quest_burst", at, BURSTS[i % BURSTS.length], 0.14);
        soundAt(dim, at, i % 3 === 0 ? "firework.large_blast" : "firework.blast", 3, 1);
        if (i % 2) system.runTimeout(() => soundAt(dim, at, "firework.twinkle", 2, 1), 10);
      }, 12);
    }, i * 8);
  }
}

function victory() {
  const { c, r, dim } = battle;
  battle.stage = "won";
  tellAll("§6§lVICTORY!", `§eYou beat ${c.battle.bossName}!`, 80);
  for (const p of participants()) sound(p, "random.totem", 0.8, 1);
  fireworks(dim, r.markers.center, r.info.floorY, r.info.radius, c.battle.settings.fireworks);
  const won = award(progress(), c.id);
  world.setDynamicProperty(PROGRESS_KEY, JSON.stringify(won.progress));
  if (won.eye) putEyeInChest(c, r, dim);
  system.runTimeout(() => {
    if (won.eye) {
      tellAll("§d§lEye of Ender!", "§7It's in the reward chest on the tower!", 80);
      for (const p of participants()) p.sendMessage(`§d§lYou won an Eye of Ender!§r It's in the reward chest on top of the tower. §d${eyesText(won.progress)}${questDone(won.progress) ? " §6That's all 12: the End is open!" : ""}`);
    } else {
      for (const p of participants()) p.sendMessage(`§aGreat fight! You already got this challenge's Eye of Ender. §d${eyesText(won.progress)}`);
    }
  }, 70);
  system.runTimeout(() => endBattle(), 160);
}

function putEyeInChest(c, r, dim) {
  const eye = new ItemStack(QUEST.eyeItem, 1);
  // the chest might have moved since the last check: look for it on the towers again
  const spots = r.info.chest ? [r.info.chest] : [];
  try {
    const box = dim.getBlock(spots[0])?.getComponent("minecraft:inventory")?.container;
    if (box && !box.addItem(eye)) {
      particle(dim, "bender:quest_burst", { x: spots[0].x + 0.5, y: spots[0].y + 1.5, z: spots[0].z + 0.5 }, { red: 0.4, green: 1, blue: 0.7 });
      return;
    }
  } catch {
    // No chest: drop it on the tower instead.
  }
  try {
    dim.spawnItem(eye, towerTop(dim, r, 0));
  } catch {
    for (const p of participants()) giveOrDrop(p, new ItemStack(QUEST.eyeItem, 1));
  }
}

function lose() {
  if (!battle) return;
  battle.stage = "lost";
  const boss = battle.bossId ? world.getEntity(battle.bossId) : undefined;
  try {
    boss?.remove();
  } catch {
    // Already gone.
  }
  tellAll("§cThe Warden won...", "§eTry again from the Challenge Book!", 80);
  for (const p of participants()) {
    p.sendMessage("§cThe Warden won this time.§r Everyone was down at once. Tap the §bChallenge Book§r to try again!");
    sound(p, "mob.warden.dig", 1, 1);
  }
  system.runTimeout(() => endBattle(), 60);
}

function stopBattle(player) {
  if (!battle) return;
  for (const p of participants()) p.sendMessage(`§7${player.name} stopped the battle.`);
  battle.stage = "stopped";
  const boss = battle.bossId ? world.getEntity(battle.bossId) : undefined;
  try {
    boss?.remove();
  } catch {
    // Already gone.
  }
  endBattle();
}

/** Everyone gets their game mode and spawn point back; Keep Inventory goes back too. */
function endBattle() {
  if (!battle) return;
  const ended = battle;
  battle = undefined;
  try {
    world.gameRules.keepInventory = ended.keepBefore;
  } catch {
    // Leave it.
  }
  world.setDynamicProperty(BATTLE_KEY, undefined);
  for (const p of world.getAllPlayers()) {
    const me = ended.players[p.id];
    if (!me) continue;
    // still on the respawn screen: they get it back when they respawn
    if (!me.down) restore(p);
  }
  schedule(ended.c, 20);
}

/** The game closed during a battle: tidy up. */
system.runTimeout(() => {
  const old = readJSON(world.getDynamicProperty(BATTLE_KEY), undefined);
  if (!old || battle) return;
  try {
    world.gameRules.keepInventory = !!old.keepBefore;
  } catch {
    // Leave it.
  }
  world.setDynamicProperty(BATTLE_KEY, undefined);
  for (const p of world.getAllPlayers()) {
    restore(p);
    p.sendMessage("§7The last battle stopped when the game closed. Start it again from the Challenge Book any time!");
  }
}, 60);

// ------------------------------------------------------------ items, blocks and the /bender:checklist command

system.beforeEvents.startup.subscribe(({ itemComponentRegistry, blockComponentRegistry, customCommandRegistry }) => {
  itemComponentRegistry.registerCustomComponent("bender:challenge_book", {
    onUse(event) {
      const player = event.source;
      if (!freshTap(player)) return;
      system.run(() => openBook(player));
    },
  });
  blockComponentRegistry.registerCustomComponent("bender:quest_marker", {
    onPlayerInteract(event) {
      const { player, block } = event;
      if (!player || !freshTap(player)) return;
      const id = block.typeId;
      system.run(() => {
        const c = challengeOf(id) ?? currentChallenge();
        if (markerOf(id)?.role === "gate" && !battle && results.get(c.id)?.complete) confirmBattle(player, c);
        else openBook(player, c);
      });
    },
  });
  customCommandRegistry.registerCommand(
    { name: "bender:checklist", description: "Open the Ender Quest checklist", permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false },
    (origin) => {
      const player = origin.sourceEntity;
      if (player?.typeId !== "minecraft:player") return { status: CustomCommandStatus.Failure, message: "Only players have a checklist." };
      system.run(() => openBook(/** @type {import("@minecraft/server").Player} */ (player)));
      return { status: CustomCommandStatus.Success };
    },
  );
});

// ------------------------------------------------------------ descriptions and the welcome

const LORE = {
  [BOOK]: ["§eTap: your goals and progress", "§7Start the battle from here too"],
  "bender:arena_center": ["§7Put it in the middle of your arena"],
  "bender:tower_base": ["§7Put one where each tower goes", "§7Then build the tower on it"],
  "bender:warden_gate": ["§7Put it on the ground in the gap", "§7in the wall where the Warden comes in"],
};

system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const container = player.getComponent("minecraft:inventory")?.container;
    if (!container) continue;
    for (let slot = 0; slot < container.size; slot++) {
      const item = container.getItem(slot);
      if (!item) continue;
      const lore = LORE[item.typeId];
      if (!lore || item.getLore().length > 0) continue;
      try {
        item.setLore(lore);
        container.setItem(slot, item);
      } catch {
        // Try again next time.
      }
    }
  }
}, 40);

function welcome(player) {
  if (!player.isValid) return;
  const book = new ItemStack(BOOK, 1);
  book.setLore(LORE[BOOK]);
  giveOrDrop(player, book);
  giveKit(player, currentChallenge());
  title(player, "§d§lEnder Quest!", "§7Win challenges, earn Eyes of Ender", 70);
  player.sendMessage(`§d§lWelcome to the Ender Quest!§r Win each challenge to earn an §dEye of Ender§r. Get 12 and you can open the End! Tap the §bChallenge Book§r to see your goals. §d${eyesText(progress())}`);
}
