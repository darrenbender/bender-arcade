// ============================================================================
//  Bender Ender Quest: ALL THE SETTINGS
//
//  Every number and kit lives in this one file. Change a number, save, then
//  rebuild the .mcaddon (see README.md) and import it again.
//
//  Distances and heights are in blocks. Times are in ticks (20 ticks = 1 second).
// ============================================================================

/** The whole quest: one Eye of Ender per challenge. */
export const QUEST = {
  eyesNeeded: 12, // Eyes of Ender to open the End portal
  eyeItem: "minecraft:ender_eye",
  oneEyePerChallenge: true, // winning a challenge again is just for fun
};

/** Challenge 1: The Warden Arena. */
export const WARDEN_ARENA = {
  // ---- Phase 1: the build goals
  // The Challenge Kit: the special blocks that mark where things go, plus a few helpers.
  buildKit: [
    { item: "bender:arena_center", count: 1 },
    { item: "bender:tower_base", count: 2 },
    { item: "bender:warden_gate", count: 1 },
    { item: "minecraft:chest", count: 1 },
    { item: "minecraft:ladder", count: 64 },
  ],
  arena: {
    minSize: 30, // the inside must be at least this wide, both ways (30 = 30 × 30)
    minWallHeight: 6, // walls at least this tall, all the way round
    maxRadius: 40, // how far from the Arena Center the walls can be
    minFloorPercent: 90, // how much of the inside must have a floor under it
  },
  towers: {
    minHeight: 15, // each tower at least this tall (above the arena floor)
    minGap: 12, // towers at least this far apart, so you need the grappling hook
    maxGap: 24, // ...but not further than the hook can reach (it reaches 30)
    footprint: 3, // how far a tower can spread from its Tower Base (3 = up to 7 × 7)
    climbFreeLevels: 2, // levels at the bottom and top that don't need a ladder
    maxScan: 64, // the tallest tower the checker looks at
  },
  gate: {
    minWidth: 3, // the gate opening: at least this wide...
    minHeight: 4, // ...and this tall (the Warden is 3 blocks tall)
    wallDistance: 3, // how close to the wall the Warden Gate block must be
  },
  chest: {
    nearTop: 3, // the reward chest counts if it's this close to a tower's top
  },
  sky: {
    minOpenPercent: 90, // how much of the arena floor must see the sky
    sampleEvery: 3, // check every 3rd block (faster)
  },
  checking: {
    delayAfterBuild: 20, // wait this long after a block is placed or broken
    every: 200, // also re-check this often while someone is near the arena
    nearDistance: 64, // "near the arena" means within this many blocks
    blocksPerTick: 400, // how many blocks the checker reads per tick (lower = smoother)
  },

  // ---- Phase 2: the battle
  battle: {
    countdown: [3, 2, 1], // the countdown before FIGHT!
    wardenHealth: 250, // the Warden's health (vanilla is 500; less = easier)
    wardenReturnsAfter: 100, // if the Warden digs away, it comes back after this long
    keepInventory: true, // keep your items when you die (only during the battle)
    clearOtherMonsters: true, // just the Warden: other monsters in the arena vanish
    safeSpotDistance: 8, // where you respawn: this far outside the wall
    fireworks: 12, // fireworks when you win
    // The starter kit each player gets at the top of a tower.
    // "needs" = the add-on that has to be switched on for that item.
    kit: [
      { item: "minecraft:bow", count: 1 },
      { item: "minecraft:arrow", count: 64 },
      { item: "minecraft:cooked_beef", count: 16 },
      { item: "bender:grapple_hook", count: 1, needs: "Bender Power Suits" },
    ],
  },
};
