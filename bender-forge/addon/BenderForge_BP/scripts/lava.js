// Lava Sword rules: the 3-swing combo (slash left, slash right, slam down), where the lava
// trail goes during each swing, and which monsters each swing hits.
// No Minecraft imports, so this can be tested outside the game.

/** The swings, in combo order. ticks: how long the swing takes (20 ticks = 1 second). */
export const SWINGS = [
  { key: "left", title: "Lava Slash!", animation: "animation.bender_forge.lava_slash_left", ticks: 8, hitAt: 5, damage: 7, fire: 4, reach: 3.5, cone: 150 },
  { key: "right", title: "Lava Slash!", animation: "animation.bender_forge.lava_slash_right", ticks: 8, hitAt: 5, damage: 7, fire: 4, reach: 3.5, cone: 150 },
  { key: "down", title: "LAVA SLAM!", animation: "animation.bender_forge.lava_slam", ticks: 12, hitAt: 7, damage: 10, fire: 6, reach: 4, cone: 360, rest: 10 },
];
export const COMBO_GAP = 30; // tap again within 1.5 seconds to keep the combo going
export const CONTROLLER = "bender_forge_lava";
const DEG = Math.PI / 180;

/**
 * A tap with the Lava Sword. state = { index, lastTick, busyUntil }.
 * Returns the swing to do (0 left, 1 right, 2 down), or -1 while the last swing is still going.
 */
export function nextSwing(state, tick) {
  if (tick < state.busyUntil) return -1;
  const index = tick - state.lastTick <= COMBO_GAP ? (state.index + 1) % SWINGS.length : 0;
  const s = SWINGS[index];
  state.index = index;
  state.lastTick = tick;
  state.busyUntil = tick + s.ticks + (s.rest ?? 0);
  return index;
}

/** Which way you face (yaw in degrees, like Minecraft: 0 = south) and your right-hand side. */
export function facing(yaw) {
  const y = yaw * DEG;
  return { ahead: { x: -Math.sin(y), z: Math.cos(y) }, right: { x: -Math.cos(y), z: -Math.sin(y) } };
}

/**
 * Where the sword's lava trail is, part-way (t from 0 to 1) through a swing, as an offset from
 * the player's feet. Slashes cut diagonally in front of you (left: from high on your right down
 * to low on your left; right: the other way). The slam comes down from over your head to the
 * ground in front of you.
 */
export function trailPoint(swing, yaw, t) {
  const { ahead, right } = facing(yaw);
  const R = 1.9;
  if (swing.key === "down") {
    const a = (80 - 125 * t) * DEG; // from up high to down at the ground
    return { x: ahead.x * R * Math.cos(a), y: 1.45 + R * Math.sin(a), z: ahead.z * R * Math.cos(a) };
  }
  const from = swing.key === "left" ? 60 : -60; // degrees to your right
  const side = (from - 2 * from * t) * DEG;
  return {
    x: (ahead.x * Math.cos(side) + right.x * Math.sin(side)) * R,
    y: 2.7 - 2.0 * t,
    z: (ahead.z * Math.cos(side) + right.z * Math.sin(side)) * R,
  };
}

/** Does a swing hit something at `target` (offset from the player's feet)? */
export function inSwing(swing, yaw, target) {
  const flat = Math.hypot(target.x, target.z);
  if (flat > swing.reach || target.y < -1.5 || target.y > 3) return false;
  if (swing.cone >= 360 || flat < 0.5) return true;
  const { ahead } = facing(yaw);
  const cos = (target.x * ahead.x + target.z * ahead.z) / flat;
  return cos >= Math.cos((swing.cone / 2) * DEG);
}

/**
 * The swing animations, as keyframes for the player's right arm and body (degrees), and the
 * same in first person: smaller, so the sword sweeps across your view instead of off-screen.
 * The numbers work like vanilla's (the bow pose turns the left arm by +28.65 to bring it in):
 * arm x -90 points the arm forward and -180 straight up; arm and body y + turn toward your
 * right; body x + leans forward.
 */
export const KEYFRAMES = {
  // a held sword points out of the fist, so the slashes are diagonal cuts: the arm goes up
  // to one side (z tilts it: + to your left), then cuts down across to the other side
  left: {
    length: 0.4,
    rightArm: { "0.0": [-140, 10, -35], "0.1": [-160, 10, -45], "0.25": [-50, -65, 0], "0.4": [-40, -40, 0] },
    body: { "0.0": [0, 15, 0], "0.1": [-5, 20, 0], "0.25": [12, -28, 0], "0.4": [5, -12, 0] },
  },
  right: {
    length: 0.4,
    rightArm: { "0.0": [-140, -10, 40], "0.1": [-160, -10, 50], "0.25": [-50, 55, 0], "0.4": [-40, 35, 0] },
    body: { "0.0": [0, -15, 0], "0.1": [-5, -20, 0], "0.25": [12, 25, 0], "0.4": [5, 12, 0] },
  },
  down: {
    length: 0.6,
    rightArm: { "0.0": [-120, -12, 0], "0.15": [-175, -15, 0], "0.32": [-60, -10, 0], "0.6": [-40, -5, 0] },
    body: { "0.0": [0, 0, 0], "0.15": [-8, 0, 0], "0.32": [18, 0, 0], "0.6": [5, 0, 0] },
  },
};
export const FIRST_PERSON = 0.35; // first person moves this much of the third-person angles
