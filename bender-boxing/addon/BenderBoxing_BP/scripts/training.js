// Bender Boxing training rules. No Minecraft imports, so this file can be
// run and tested outside the game.
//
// Every punch on a bag earns training points. Points add up to levels, and
// each level gives 2 extra hearts. A bag can only train you up to its own
// level: the Hay Bag gets you to level 1, the Netherite Bag all the way to 5.

export const BAG_ID = "bender:punching_bag";
export const PROGRESS_KEY = "bender:boxing_points";

/** The bags, softest first. Each one trains you up to its maxLevel. */
export const BAGS = [
  { key: "hay", name: "Hay Bag", kit: "bender:hay_bag_kit", points: 1, maxLevel: 1, color: "§e", sound: "dig.grass", pitch: 0.9 },
  { key: "leather", name: "Leather Bag", kit: "bender:leather_bag_kit", points: 2, maxLevel: 2, color: "§6", sound: "armor.equip_leather", pitch: 0.8 },
  { key: "iron", name: "Iron Bag", kit: "bender:iron_bag_kit", points: 3, maxLevel: 3, color: "§f", sound: "armor.equip_iron", pitch: 0.9 },
  { key: "diamond", name: "Diamond Bag", kit: "bender:diamond_bag_kit", points: 4, maxLevel: 4, color: "§b", sound: "armor.equip_diamond", pitch: 1 },
  { key: "netherite", name: "Netherite Bag", kit: "bender:netherite_bag_kit", points: 5, maxLevel: 5, color: "§d", sound: "armor.equip_netherite", pitch: 0.8 },
];

/** The gloves. `power` speeds up training; `punch` is extra damage on monsters. */
export const GLOVES = [
  { id: "bender:training_gloves", name: "Training Gloves", color: "§c", power: 1, punch: 2 },
  { id: "bender:pro_gloves", name: "Pro Gloves", color: "§9", power: 1.5, punch: 4 },
  { id: "bender:champion_gloves", name: "Champion Gloves", color: "§6", power: 2, punch: 6 },
];

/** Points you need in total to reach each level (index = level). */
export const LEVEL_POINTS = [0, 100, 400, 1000, 2000, 3500];
export const MAX_LEVEL = LEVEL_POINTS.length - 1;
export const BASE_HEARTS = 10;
export const HEARTS_PER_LEVEL = 2;

/** Punches closer together than this (in ticks) don't count. 20 ticks = 1 second. */
export const PUNCH_GAP = 5;
/** Keep punching at least this often (in ticks) to build a combo. */
export const COMBO_GAP = 30;

export function bagIndexOf(materialNumber) {
  const i = Math.round(Number(materialNumber) || 0);
  return Math.min(BAGS.length - 1, Math.max(0, i));
}

export function gloveIndexOf(typeId) {
  return GLOVES.findIndex((g) => g.id === typeId);
}

/** The best gloves among the given item ids, or -1 if none are gloves. */
export function bestGloves(typeIds) {
  let best = -1;
  for (const id of typeIds) best = Math.max(best, gloveIndexOf(id));
  return best;
}

export function levelFor(points) {
  let level = 0;
  for (let l = 1; l <= MAX_LEVEL; l++) if (points >= LEVEL_POINTS[l]) level = l;
  return level;
}

export function heartsFor(level) {
  return BASE_HEARTS + HEARTS_PER_LEVEL * level;
}

/** How far you are through your current level, from 0 to 1. */
export function progressFor(points) {
  const level = levelFor(points);
  if (level >= MAX_LEVEL) return { level, fraction: 1, toGo: 0 };
  const from = LEVEL_POINTS[level];
  const to = LEVEL_POINTS[level + 1];
  return { level, fraction: Math.min(1, Math.max(0, (points - from) / (to - from))), toGo: Math.ceil(to - points) };
}

/** Combos make training faster: x1.5 from 5 punches in a row, x2 from 10. */
export function comboBoost(combo) {
  if (combo >= 10) return 2;
  if (combo >= 5) return 1.5;
  return 1;
}

/** The softest bag that can still make you stronger, or -1 at the top level. */
export function nextBagFor(level) {
  return BAGS.findIndex((b) => b.maxLevel > level);
}

/**
 * One punch on a bag.
 * @param {{ points: number, lastTick: number, combo: number }} state
 * @param {number} bagIndex
 * @param {number} gloveIndex
 * @param {number} tick
 */
export function punch(state, bagIndex, gloveIndex, tick) {
  const bag = BAGS[bagIndex];
  const glove = GLOVES[gloveIndex];
  const points = Math.max(0, Number(state.points) || 0);
  const level = levelFor(points);
  const result = {
    points,
    lastTick: state.lastTick,
    combo: state.combo,
    counted: false,
    gained: 0,
    level,
    levelUp: 0,
    tooSoft: false,
    maxed: false,
  };
  if (!bag || !glove) return result;
  if (tick - state.lastTick < PUNCH_GAP) return result;

  result.counted = true;
  result.combo = tick - state.lastTick <= COMBO_GAP ? state.combo + 1 : 1;
  result.lastTick = tick;
  if (level >= MAX_LEVEL) {
    result.maxed = true;
    return result;
  }
  if (level >= bag.maxLevel) {
    result.tooSoft = true;
    return result;
  }
  const cap = LEVEL_POINTS[bag.maxLevel];
  const earned = bag.points * glove.power * comboBoost(result.combo);
  result.points = Math.min(cap, points + earned);
  result.gained = result.points - points;
  result.level = levelFor(result.points);
  if (result.level > level) result.levelUp = result.level;
  return result;
}

function bar(fraction, size = 10) {
  const full = Math.round(fraction * size);
  return "§a" + "|".repeat(full) + "§8" + "|".repeat(size - full);
}

/** The line shown above the hotbar after a punch. */
export function punchMessage(result, bagIndex) {
  const bag = BAGS[bagIndex];
  if (result.maxed) return `§6§lChampion!§r You have all ${heartsFor(MAX_LEVEL)} hearts. §bCombo x${result.combo}`;
  if (result.tooSoft) {
    const next = BAGS[nextBagFor(result.level)];
    return `§eToo easy!§r The ${bag.name} can't make you stronger. Try the ${next.color}${next.name}§r!`;
  }
  const p = progressFor(result.points);
  const combo = result.combo >= 5 ? ` §b§lCombo x${result.combo}!` : ` §7Combo x${result.combo}`;
  return `§lLevel ${p.level}§r ${bar(p.fraction)} §f${Math.floor(p.fraction * 100)}%${combo}`;
}

/** The line shown while you hold your gloves. */
export function statusMessage(points) {
  const p = progressFor(points);
  const hearts = `§c${heartsFor(p.level)} hearts§r`;
  if (p.level >= MAX_LEVEL) return `§6§lChampion!§r Level ${p.level}, ${hearts}`;
  const next = BAGS[nextBagFor(p.level)];
  return `§lLevel ${p.level}§r, ${hearts} ${bar(p.fraction)} §7Train on: ${next.color}${next.name}`;
}

// ------------------------------------------------------------ muscles and power
//
// Training also makes you look buff (everyone sees it) and makes you stronger:
// faster mining at every level, and from level 3 a Power Punch: punch a natural
// block with your fists (or gloves) and it smashes, with the blocks around it.
// Natural blocks only, so builds stay safe.

/** How much bigger you are at the top level. Each level is a fifth of the way there. */
export const BUFF = { width: 0.3, depth: 0.35, arms: 0.25, legs: 0.15 };
export const BUFF_CONTROLLER = "bender_boxing_buff";
export const buffAnimation = (level) => `animation.bender_boxing.buff_${level}`;

/**
 * Bone sizes for a level: a wider, deeper chest (which also pushes the shoulders out
 * and thickens the arms), extra-thick arms, thicker legs, and the head kept normal.
 */
export function buffScales(level) {
  const t = Math.max(0, Math.min(MAX_LEVEL, level)) / MAX_LEVEL;
  const r = (v) => Math.round(v * 1000) / 1000;
  const w = 1 + BUFF.width * t;
  const d = 1 + BUFF.depth * t;
  const a = 1 + BUFF.arms * t;
  const l = 1 + BUFF.legs * t;
  return { body: [r(w), 1, r(d)], head: [r(1 / w), 1, r(1 / d)], arms: [r(a), 1, r(a)], legs: [r(l), 1, r(l)] };
}

/** Haste (faster mining): Haste I at levels 1-2, II at 3-4, III at 5. -1 = none. */
export function hasteFor(level) {
  return level <= 0 ? -1 : Math.ceil(Math.min(level, MAX_LEVEL) / 2) - 1;
}

export const POWER_PUNCH_LEVEL = 3;
/** Punches between smashes (in ticks), so one punch is one smash. */
export const SMASH_GAP = 6;

/** How strong a trained punch is, as a pickaxe tier: from level 3, as strong as diamond. */
export function punchTier(level) {
  return level >= POWER_PUNCH_LEVEL ? 4 : 0;
}

/** Fists and boxing gloves smash; tools and blocks in your hand mine as normal. */
export function smashesWith(heldTypeId) {
  return !heldTypeId || GLOVES.some((g) => g.id === heldTypeId);
}

/** The Power Punch, as [across, up] steps from the block you mine. */
export function powerShape(level) {
  if (level < POWER_PUNCH_LEVEL) return [[0, 0]];
  if (level === 3) return [[0, 0], [0, 1], [0, -1]];
  if (level === 4) return [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]];
  const all = [];
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) all.push([u, v]);
  return all;
}

/**
 * The other blocks a Power Punch breaks, facing the player: looking ahead it's a wall
 * in front of you (up and down, side to side); looking down or up it's flat on the floor.
 */
export function punchCells(level, hit, look) {
  const ax = Math.abs(look.x);
  const ay = Math.abs(look.y);
  const az = Math.abs(look.z);
  let U;
  let V;
  if (ay > 0.75) {
    U = [1, 0, 0];
    V = [0, 0, 1];
  } else if (ax >= az) {
    U = [0, 0, 1];
    V = [0, 1, 0];
  } else {
    U = [1, 0, 0];
    V = [0, 1, 0];
  }
  return powerShape(level)
    .filter(([u, v]) => u !== 0 || v !== 0)
    .map(([u, v]) => ({ x: hit.x + U[0] * u + V[0] * v, y: hit.y + U[1] * u + V[1] * v, z: hit.z + U[2] * u + V[2] * v }));
}

/** Pickaxe tiers: 0 hand, 1 wood or gold, 2 stone or copper, 3 iron, 4 diamond or netherite. */
export function toolTier(typeId) {
  const m = /^minecraft:([a-z]+)_pickaxe$/.exec(typeId ?? "");
  if (!m) return 0;
  return { wooden: 1, golden: 1, stone: 2, copper: 2, iron: 3, diamond: 4, netherite: 4 }[m[1]] ?? 0;
}

/**
 * Natural blocks a Power Punch can break: what each drops, and the pickaxe it needs.
 * Building blocks (planks, bricks, glass, wool, concrete, cobblestone...) aren't here.
 */
export const NATURAL = {};
function natural(ids, drop, tier, sound, min = 1, max = min) {
  for (const id of ids) NATURAL[`minecraft:${id}`] = { drop: drop === "self" ? `minecraft:${id}` : drop && `minecraft:${drop}`, tier, sound, min, max };
}
natural(["stone"], "cobblestone", 1, "dig.stone");
natural(["deepslate"], "cobbled_deepslate", 1, "dig.stone");
natural(["granite", "diorite", "andesite", "calcite", "tuff", "dripstone_block", "sandstone", "red_sandstone", "blackstone", "basalt", "smooth_basalt", "end_stone", "magma"], "self", 1, "dig.stone");
natural(["netherrack", "crimson_nylium", "warped_nylium"], "netherrack", 1, "dig.stone");
natural(["coal_ore", "deepslate_coal_ore"], "coal", 1, "dig.stone");
natural(["nether_gold_ore"], "gold_nugget", 1, "dig.stone", 2, 6);
natural(["quartz_ore"], "quartz", 1, "dig.stone");
natural(["copper_ore", "deepslate_copper_ore"], "raw_copper", 2, "dig.stone", 2, 5);
natural(["iron_ore", "deepslate_iron_ore"], "raw_iron", 2, "dig.stone");
natural(["lapis_ore", "deepslate_lapis_ore"], "lapis_lazuli", 2, "dig.stone", 4, 9);
natural(["gold_ore", "deepslate_gold_ore"], "raw_gold", 3, "dig.stone");
natural(["redstone_ore", "deepslate_redstone_ore", "lit_redstone_ore", "lit_deepslate_redstone_ore"], "redstone", 3, "dig.stone", 4, 5);
natural(["diamond_ore", "deepslate_diamond_ore"], "diamond", 3, "dig.stone");
natural(["emerald_ore", "deepslate_emerald_ore"], "emerald", 3, "dig.stone");
natural(["dirt", "coarse_dirt", "dirt_with_roots", "mud", "moss_block", "mangrove_roots", "muddy_mangrove_roots"], "self", 0, "dig.gravel");
natural(["grass_block", "podzol", "mycelium"], "dirt", 0, "dig.grass");
natural(["sand", "red_sand", "soul_sand", "soul_soil"], "self", 0, "dig.sand");
natural(["gravel"], "gravel", 0, "dig.gravel");
natural(["clay"], "clay_ball", 0, "dig.gravel", 4);
natural(["oak_log", "spruce_log", "birch_log", "jungle_log", "acacia_log", "dark_oak_log", "mangrove_log", "cherry_log", "pale_oak_log", "crimson_stem", "warped_stem"], "self", 0, "dig.wood");
natural(["snow"], "snowball", 0, "dig.snow", 4);
natural(["glowstone"], "glowstone_dust", 0, "dig.stone", 2, 4);
natural(["amethyst_block"], "self", 1, "dig.stone");
natural(["nether_wart_block", "warped_wart_block", "shroomlight"], "self", 0, "dig.grass");
natural(["red_mushroom_block"], "red_mushroom", 0, "dig.wood", 0, 2);
natural(["brown_mushroom_block"], "brown_mushroom", 0, "dig.wood", 0, 2);
natural(["mushroom_stem"], undefined, 0, "dig.wood");
natural(["oak_leaves", "spruce_leaves", "birch_leaves", "jungle_leaves", "acacia_leaves", "dark_oak_leaves", "mangrove_leaves", "cherry_leaves", "pale_oak_leaves", "azalea_leaves"], undefined, 0, "dig.grass");

/** What a natural block drops when a Power Punch breaks it (gravel sometimes gives flint). */
export function dropFor(entry, random = Math.random) {
  if (!entry?.drop) return undefined;
  if (entry.drop === "minecraft:gravel" && random() < 0.1) return { item: "minecraft:flint", count: 1 };
  const count = entry.min + Math.floor(random() * (entry.max - entry.min + 1));
  return count > 0 ? { item: entry.drop, count } : undefined;
}

/** Can this tool break this block in a Power Punch? (Too weak a pickaxe: it stays.) */
export function canPunch(entry, tier) {
  return !!entry && tier >= entry.tier;
}

/** What your training gives you, in a few words. */
export function powerText(level) {
  const haste = hasteFor(level);
  if (haste < 0) return "";
  const parts = [`Mining speed ${"I".repeat(haste + 1)}`];
  const blocks = powerShape(level).length;
  if (blocks > 1) parts.push(`Power Punch: ${blocks} blocks`);
  return parts.join(" · ");
}

/** What's new when you reach a level. */
export function powerNews(level) {
  if (level === 1) return "§bYour muscles are growing!§r You mine a little faster too.";
  if (level === 2) return "§bBigger muscles!§r";
  if (level === POWER_PUNCH_LEVEL) return `§6New power: Power Punch!§r Punch stone, dirt, ore or logs with your fists or gloves: ${powerShape(level).length} blocks smash at once. §7Sneak to mine just one.`;
  if (level > POWER_PUNCH_LEVEL) return `§6Power Punch: ${powerShape(level).length} blocks at once!§r And even bigger muscles.`;
  return "";
}
