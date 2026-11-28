// All the challenges in the Ender Quest, in order. Each one wins one Eye of Ender.
//
// To add a challenge:
//   1. Put its settings in config.js (like WARDEN_ARENA).
//   2. Make challenges/<name>.js with a check(reader, markers) generator that returns
//      { loaded, goals: [{ key, title, done, text, hint }], done, total, complete, info }
//      (see warden_arena.js), and HOW_TO lines for the Challenge Book.
//   3. Add it to CHALLENGES below, with its marker blocks and its battle.
//   4. Add any new marker blocks to the behavior pack (blocks/) with the
//      "bender:quest_marker" component, plus their textures in the resource pack.

import { WARDEN_ARENA } from "../config.js";
import { CENTER_ID, GATE_ID, HOW_TO, TOWER_ID, checkArena } from "./warden_arena.js";

/**
 * markers: the special blocks the builder places. role is where it's kept
 * ("center" and "gate" hold one, "towers" holds a list up to max).
 * battle: "boss" means fight one mob that comes in at info.wardenSpawn.
 */
export const CHALLENGES = [
  {
    id: "warden_arena",
    number: 1,
    name: "The Warden Arena",
    short: "Warden Arena",
    markers: [
      { id: CENTER_ID, role: "center", name: "Arena Center", max: 1 },
      { id: TOWER_ID, role: "towers", name: "Tower Base", max: 2 },
      { id: GATE_ID, role: "gate", name: "Warden Gate", max: 1 },
    ],
    buildKit: WARDEN_ARENA.buildKit,
    howTo: HOW_TO,
    check: (reader, markers) => checkArena(reader, markers, WARDEN_ARENA),
    battle: { type: "boss", boss: "minecraft:warden", bossName: "the Warden", settings: WARDEN_ARENA.battle, checking: WARDEN_ARENA.checking },
  },
];

export const MARKER_IDS = new Set(CHALLENGES.flatMap((c) => c.markers.map((m) => m.id)));

export function challengeOf(markerId) {
  return CHALLENGES.find((c) => c.markers.some((m) => m.id === markerId));
}

export function markerOf(markerId) {
  for (const c of CHALLENGES) {
    const m = c.markers.find((x) => x.id === markerId);
    if (m) return m;
  }
  return undefined;
}
