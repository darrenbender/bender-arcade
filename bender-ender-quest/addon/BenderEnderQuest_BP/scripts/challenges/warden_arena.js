// Challenge 1: The Warden Arena.
//
// Phase 1 (build): an outdoor arena with walls all the way round, two climbing towers far
// enough apart to need the grappling hook, a gate for the Warden, a reward chest on top
// of a tower, and open sky. The builder marks things with special blocks: Arena Center,
// Tower Base (x2) and Warden Gate. The reward chest is an ordinary chest.
//
// Phase 2 (battle): just the Warden, out of the gate. Its health and the starter kit are
// in config.js.
//
// No Minecraft imports: the checks read blocks through a small "reader", so they can be
// tested outside the game.

import { WARDEN_ARENA } from "../config.js";

export const CENTER_ID = "bender:arena_center";
export const TOWER_ID = "bender:tower_base";
export const GATE_ID = "bender:warden_gate";

/** Blocks you can walk or see through: not walls, not floors, not towers. */
const SOFT = new RegExp(
  [
    "^minecraft:(air|water|flowing_water|lava|flowing_lava|light_block.*|structure_void|short_grass|tall_grass|fern|large_fern|deadbush|dead_bush|seagrass|kelp|web|cobweb|snow_layer|redstone_wire|tripwire|lever|ladder|vine|scaffolding|frame|glow_frame|flower_pot|sea_pickle|lantern|soul_lantern|glow_lichen|sculk_vein|pink_petals|hanging_roots|sweet_berry_bush|rose_bush|peony|lilac|sunflower|candle|torchflower|pitcher_plant|bush|firefly_bush|leaf_litter|wildflowers|short_dry_grass|tall_dry_grass)$",
    "torch$", "sapling$", "_mushroom$", "_fungus$", "_roots$", "flower$", "tulip$", "daisy$", "orchid$", "allium$", "poppy$", "dandelion$", "lily_of_the_valley$", "wither_rose$",
    "carpet$", "_button$", "sign$", "banner$", "rail$", "pressure_plate$", "door$", "fence_gate$", "_candle$", "vines?$", "_head$", "skull$",
    "^bender:(arena_center|warden_gate)$",
  ].join("|"),
);
const CLIMB = /ladder$|vines?$|scaffolding$/;
const CHEST = /^minecraft:(chest|trapped_chest)$/;

export const isSoft = (id) => SOFT.test(id);
export const isSolid = (id) => !SOFT.test(id);
export const isClimbable = (id) => CLIMB.test(id);
export const isChest = (id) => CHEST.test(id);

class Unloaded extends Error {}

/** North is -z, east is +x. */
export function compass(dx, dz) {
  const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  const a = Math.atan2(dz, dx);
  return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

const key = (x, z) => `${x},${z}`;

/**
 * Check the arena. `reader.block(x, y, z)` gives a block id (undefined if that part of the
 * world isn't loaded); `reader.top(x, z)` gives the y of the highest block. `markers` is
 * { center, towers: [], gate } with block positions. A generator: it yields now and then so
 * the game doesn't lag; the result is the generator's return value.
 */
export function* checkArena(reader, markers, cfg = WARDEN_ARENA) {
  let reads = 0;
  const batch = cfg.checking.blocksPerTick;
  const block = (x, y, z) => {
    const id = reader.block(x, y, z);
    if (id === undefined) throw new Unloaded();
    reads++;
    return id;
  };
  try {
    return yield* measure();
  } catch (e) {
    if (e instanceof Unloaded) return { loaded: false };
    throw e;
  }

  function* pause() {
    if (reads >= batch) {
      reads = 0;
      yield;
    }
  }

  function* measure() {
    const { center, gate } = markers;
    const towers = markers.towers.slice(0, 2);
    const goals = [];
    /** @type {{ towers: { x: number, z: number, top: number, height: number }[], chest?: { x: number, y: number, z: number }, [k: string]: any }} */
    const info = { towers: [], chest: undefined };

    // ---------------------------------------------------------- the arena
    let F; // the floor level
    let enclosed = false;
    let leak;
    let walls = 0; // wall blocks the flood bumped into
    const inside = new Set(); // cells (x,z) inside the arena, at head height
    let box;
    let wallMin = Infinity;
    /** @type {{ x: number, z: number } | undefined} */
    let wallLow;
    let floorPct = 0;
    const R = cfg.arena.maxRadius;
    const plug = new Set();
    if (center) {
      // Is the Arena Center sunk into the floor, or sitting on top of it?
      let solidAround = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (isSolid(block(center.x + dx, center.y, center.z + dz))) solidAround++;
      }
      F = solidAround >= 5 ? center.y : center.y - 1;
      info.floorY = F;
      // the gate opening is plugged while we look for holes
      if (gate) {
        const r = Math.ceil(cfg.gate.minWidth / 2) + 1;
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) plug.add(key(gate.x + dx, gate.z + dz));
      }
      // flood the inside, one layer at head height
      const y = F + 2;
      const open = (x, z) => !plug.has(key(x, z)) && isSoft(block(x, y, z));
      /** @type {number[] | undefined} */
      let start = [center.x, center.z];
      if (!open(...start)) {
        start = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [center.x + dx, center.z + dz]).find(([x, z]) => open(x, z));
      }
      if (start) {
        const queue = [start];
        inside.add(key(...start));
        while (queue.length) {
          const [x, z] = /** @type {number[]} */ (queue.shift());
          if (Math.max(Math.abs(x - center.x), Math.abs(z - center.z)) >= R) {
            leak = { x, z };
            break;
          }
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const nz = z + dz;
            if (inside.has(key(nx, nz))) continue;
            if (open(nx, nz)) {
              inside.add(key(nx, nz));
              queue.push([nx, nz]);
            } else walls++;
          }
          yield* pause();
        }
        enclosed = !leak;
      }
      if (enclosed) {
        box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
        for (const k of inside) {
          const [x, z] = k.split(",").map(Number);
          box.minX = Math.min(box.minX, x);
          box.maxX = Math.max(box.maxX, x);
          box.minZ = Math.min(box.minZ, z);
          box.maxZ = Math.max(box.maxZ, z);
        }
        // the floor under the inside (every other block)
        let floored = 0;
        let sampled = 0;
        for (const k of inside) {
          const [x, z] = k.split(",").map(Number);
          if ((x + z) % 2 !== 0) continue;
          sampled++;
          if (isSolid(block(x, F, z)) || isSolid(block(x, F + 1, z))) floored++;
          yield* pause();
        }
        floorPct = sampled ? Math.floor((floored / sampled) * 100) : 0;
        // the walls: walk out from the center in 64 directions to the last inside block;
        // the next block is the wall
        const heights = new Map();
        for (let i = 0; i < 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          let last = 0;
          for (let r = 0; r <= R + 1; r += 0.5) {
            if (inside.has(key(Math.round(center.x + Math.cos(a) * r), Math.round(center.z + Math.sin(a) * r)))) last = r;
          }
          let wx = center.x;
          let wz = center.z;
          for (let r = last; r <= R + 2; r += 0.5) {
            wx = Math.round(center.x + Math.cos(a) * r);
            wz = Math.round(center.z + Math.sin(a) * r);
            if (!inside.has(key(wx, wz))) break;
          }
          if (plug.has(key(wx, wz))) continue; // the gate
          let h = heights.get(key(wx, wz));
          if (h === undefined) {
            h = 0;
            while (h < cfg.arena.minWallHeight && isSolid(block(wx, F + 1 + h, wz))) h++;
            heights.set(key(wx, wz), h);
          }
          if (h < wallMin) {
            wallMin = h;
            wallLow = { x: wx, z: wz };
          }
          yield* pause();
        }
        if (wallMin === Infinity) wallMin = 0;
      }
    }
    const width = box ? box.maxX - box.minX + 1 : 0;
    const depth = box ? box.maxZ - box.minZ + 1 : 0;
    const A = cfg.arena;
    {
      let text;
      let hint;
      if (!center) {
        text = "Place the Arena Center block";
        hint = "Put the Arena Center block in the middle of the ground where your arena will be.";
      } else if (!enclosed) {
        const where = leak ? compass(leak.x - center.x, leak.z - center.z) : "";
        const hardlyAny = walls < 2 * A.minSize; // no real wall yet, just a few blocks
        text = leak && !hardlyAny ? `Hole in the wall (${where} side)` : "Build walls all the way round";
        hint = `Build a wall all the way round the Arena Center. The only gap can be the Warden Gate.${leak ? ` There's a gap on the ${where} side.` : ""}`;
      } else {
        text = `Size ${Math.min(width, depth)} × ${Math.max(width, depth)} (need ${A.minSize} × ${A.minSize}) · Walls ${Math.min(wallMin, A.minWallHeight)} / ${A.minWallHeight} tall`;
        if (floorPct < A.minFloorPercent) text += ` · Floor ${floorPct}%`;
        const tips = [];
        if (Math.min(width, depth) < A.minSize) tips.push(`Make the arena bigger: at least ${A.minSize} blocks across, both ways.`);
        if (wallMin < A.minWallHeight) tips.push(`Make the walls ${A.minWallHeight} blocks tall.${wallLow ? ` The lowest part is on the ${compass(wallLow.x - center.x, wallLow.z - center.z)} side.` : ""}`);
        if (floorPct < A.minFloorPercent) tips.push("Fill in the floor: there are holes in it.");
        hint = tips.join(" ") || "Great arena!";
      }
      const done = !!center && enclosed && Math.min(width, depth) >= A.minSize && wallMin >= A.minWallHeight && floorPct >= A.minFloorPercent;
      goals.push({ key: "arena", title: "Arena floor and walls", done, text, hint });
    }

    // ---------------------------------------------------------- the towers
    const T = cfg.towers;
    for (let n = 0; n < 2; n++) {
      const base = towers[n];
      const title = `Tower ${n + 1}`;
      if (!base) {
        goals.push({ key: `tower${n + 1}`, title, done: false, text: "Place a Tower Base block", hint: "Put a Tower Base block where a tower goes, inside the arena. Then build the tower on it." });
        continue;
      }
      const floor = F ?? base.y;
      let top = floor;
      for (let y = floor + 1; y <= floor + T.maxScan; y++) {
        let any = false;
        for (let dx = -T.footprint; dx <= T.footprint && !any; dx++) {
          for (let dz = -T.footprint; dz <= T.footprint && !any; dz++) {
            if (isSolid(block(base.x + dx, y, base.z + dz))) any = true;
          }
        }
        yield* pause();
        if (!any) break;
        top = y;
      }
      const height = top - floor;
      let climb = 0;
      for (let y = floor + 1; y <= top; y++) {
        let found = false;
        for (let dx = -T.footprint - 1; dx <= T.footprint + 1 && !found; dx++) {
          for (let dz = -T.footprint - 1; dz <= T.footprint + 1 && !found; dz++) {
            if (isClimbable(block(base.x + dx, y, base.z + dz))) found = true;
          }
        }
        if (found) climb++;
        yield* pause();
      }
      const needClimb = Math.max(1, height - T.climbFreeLevels);
      const insideArena = !box || (base.x > box.minX && base.x < box.maxX && base.z > box.minZ && base.z < box.maxZ);
      const done = height >= T.minHeight && climb >= needClimb && insideArena && enclosed;
      let text = `${Math.min(height, T.minHeight)} / ${T.minHeight} tall · Ladder ${Math.min(climb, needClimb)} / ${needClimb}`;
      let hint = height < T.minHeight ? `Build it ${T.minHeight - height} more blocks taller.` : "Tall enough!";
      if (climb < needClimb) hint += " Put ladders or vines up the side so you can climb it.";
      if (!insideArena) {
        text = "Move it inside the arena";
        hint = "Tower Bases go inside the arena walls.";
      }
      info.towers.push({ x: base.x, z: base.z, top, height });
      goals.push({ key: `tower${n + 1}`, title, done, text, hint });
    }

    // ---------------------------------------------------------- far enough apart for the hook
    {
      let done = false;
      let text = "Build both towers first";
      let hint = "The towers need to be far apart, so you need the grappling hook to get across.";
      if (towers.length >= 2) {
        const d = Math.round(Math.hypot(towers[0].x - towers[1].x, towers[0].z - towers[1].z));
        done = d >= T.minGap && d <= T.maxGap;
        text = `${d} blocks apart (need ${T.minGap} to ${T.maxGap})`;
        hint = d < T.minGap ? `Move a tower further away: at least ${T.minGap} blocks apart.` : d > T.maxGap ? `Too far for the grappling hook! At most ${T.maxGap} blocks apart.` : "Perfect for the grappling hook!";
      }
      goals.push({ key: "gap", title: "Grapple gap", done, text, hint });
    }

    // ---------------------------------------------------------- the Warden Gate
    {
      const G = cfg.gate;
      let done = false;
      let text = "Place the Warden Gate block";
      let hint = "Make an opening in the wall for the Warden, and put the Warden Gate block on the ground in it.";
      if (gate && center && F !== undefined) {
        const dx = gate.x - center.x;
        const dz = gate.z - center.z;
        const len = Math.hypot(dx, dz) || 1;
        const toward = { x: -dx / len, z: -dz / len };
        const along = Math.abs(dx) >= Math.abs(dz) ? [0, 1] : [1, 0];
        const clear = (x, z, h) => {
          for (let y = F + 1; y < F + 1 + h; y++) if (isSolid(block(x, y, z))) return false;
          return true;
        };
        // walk from the gate toward the middle until we're inside the arena
        const plugR = Math.ceil(G.minWidth / 2) + 1;
        const path = [];
        let reached = false;
        for (let k = 0; k <= plugR + 4; k++) {
          const c = { x: Math.round(gate.x + toward.x * k), z: Math.round(gate.z + toward.z * k) };
          if (path.length && path[path.length - 1].x === c.x && path[path.length - 1].z === c.z) continue;
          if (inside.has(key(c.x, c.z))) {
            reached = true;
            info.wardenSpawn = { x: c.x + 0.5, y: F + 1, z: c.z + 0.5 };
            break;
          }
          path.push(c);
        }
        // ...and the other way it must lead outside
        const out = { x: Math.round(gate.x - toward.x * (plugR + 2)), z: Math.round(gate.z - toward.z * (plugR + 2)) };
        const inWall = enclosed && reached && !inside.has(key(out.x, out.z));
        // the opening along that path: the narrowest and lowest part
        let wide = Infinity;
        let tall = Infinity;
        for (const c of path) {
          let t = 0;
          while (t < G.minHeight + 2 && clear(c.x, c.z, t + 1)) t++;
          // how wide the gap is (at the gate's full height, or as tall as it is so far)
          const h = Math.min(t, G.minHeight);
          let w = h > 0 ? 1 : 0;
          if (w) {
            for (const sgn of [1, -1]) {
              for (let k = 1; k <= G.minWidth + 1 && clear(c.x + along[0] * k * sgn, c.z + along[1] * k * sgn, h); k++) w++;
            }
          }
          wide = Math.min(wide, w);
          tall = Math.min(tall, t);
          yield* pause();
        }
        if (!path.length) wide = tall = 0;
        done = inWall && wide >= G.minWidth && tall >= G.minHeight;
        text = !enclosed ? "Finish the walls first" : !inWall ? "Put it in a gap in the wall" : `Opening ${wide} wide × ${Math.min(tall, G.minHeight)} tall (need ${G.minWidth} × ${G.minHeight})`;
        hint = !inWall
          ? "The Warden Gate block goes on the ground, in a gap in the wall, so the Warden can walk in."
          : done ? "The Warden will come through here!" : `Make the gap at least ${G.minWidth} blocks wide and ${G.minHeight} blocks tall.`;
        if (!info.wardenSpawn) info.wardenSpawn = { x: gate.x + 0.5 + toward.x * 2, y: F + 1, z: gate.z + 0.5 + toward.z * 2 };
      }
      goals.push({ key: "gate", title: "Warden Gate", done, text, hint });
    }

    // ---------------------------------------------------------- the reward chest
    {
      for (const t of info.towers) {
        for (let y = t.top + 1; y >= t.top - cfg.chest.nearTop && !info.chest; y--) {
          for (let dx = -T.footprint - 1; dx <= T.footprint + 1 && !info.chest; dx++) {
            for (let dz = -T.footprint - 1; dz <= T.footprint + 1 && !info.chest; dz++) {
              if (isChest(block(t.x + dx, y, t.z + dz))) info.chest = { x: t.x + dx, y, z: t.z + dz };
            }
          }
          yield* pause();
        }
      }
      goals.push({
        key: "chest", title: "Reward chest", done: !!info.chest,
        text: info.chest ? "On top of a tower" : "Put a chest on top of a tower",
        hint: info.chest ? "The Eye of Ender will appear here when you win!" : "Put a chest on the very top of one of the towers. The Eye of Ender goes in it.",
      });
    }

    // ---------------------------------------------------------- open sky
    {
      let done = false;
      let text = "Finish the walls first";
      let hint = "The arena needs to be outdoors, with no roof.";
      if (enclosed) {
        let open = 0;
        let sampled = 0;
        const every = cfg.sky.sampleEvery;
        for (const k of inside) {
          const [x, z] = k.split(",").map(Number);
          if (((x % every) + every) % every !== 0 || ((z % every) + every) % every !== 0) continue;
          sampled++;
          const t = reader.top(x, z);
          if (t === undefined || t <= F + 1) open++;
          reads++;
          yield* pause();
        }
        const pct = sampled ? Math.floor((open / sampled) * 100) : 100;
        done = pct >= cfg.sky.minOpenPercent;
        text = `${pct}% open sky (need ${cfg.sky.minOpenPercent}%)`;
        hint = done ? "Lovely and open!" : "Take the roof off! The arena needs to be outside, under the sky.";
      }
      goals.push({ key: "sky", title: "Open sky", done, text, hint });
    }

    // ---------------------------------------------------------- for the battle
    if (center && enclosed) {
      const away = gate ? { x: center.x - gate.x, z: center.z - gate.z } : { x: 0, z: 1 };
      const len = Math.hypot(away.x, away.z) || 1;
      const reach = (Math.max(width, depth) / 2) * 1.42 + cfg.battle.safeSpotDistance;
      info.safe = { x: Math.round(center.x + (away.x / len) * reach) + 0.5, z: Math.round(center.z + (away.z / len) * reach) + 0.5 };
      info.box = box;
      info.radius = Math.max(width, depth) / 2 + 3;
    }
    const done = goals.filter((g) => g.done).length;
    return { loaded: true, goals, done, total: goals.length, complete: done === goals.length, info };
  }
}

/** How to play this challenge, shown in the Challenge Book. */
export const HOW_TO = [
  "§lBuild a Warden Arena!§r",
  "1. Put the §eArena Center§r in the middle.",
  "2. Build walls all the way round.",
  "3. Build 2 towers on the §eTower Bases§r, with ladders.",
  "4. Leave a gap in the wall and put the §eWarden Gate§r in it.",
  "5. Put a chest on top of a tower.",
  "Then invite Dad, and fight the Warden!",
];
