// The Ender Quest: a series of challenges, one Eye of Ender each, 12 to open the End.
// Progress and battle rules. No Minecraft imports, so this can be tested outside the game.

import { QUEST } from "./config.js";

// ------------------------------------------------------------ progress across the series

/** Progress is saved in the world as { eyes, completed: [challenge ids] }. */
export function readProgress(text) {
  try {
    const p = JSON.parse(text ?? "");
    return { eyes: Math.max(0, Number(p.eyes) || 0), completed: Array.isArray(p.completed) ? p.completed.filter((c) => typeof c === "string") : [] };
  } catch {
    return { eyes: 0, completed: [] };
  }
}

/** A challenge was won. Gives an Eye of Ender the first time (or every time, if set). */
export function award(progress, challengeId, quest = QUEST) {
  const first = !progress.completed.includes(challengeId);
  const eye = first || !quest.oneEyePerChallenge;
  return {
    progress: {
      eyes: eye ? Math.min(quest.eyesNeeded, progress.eyes + 1) : progress.eyes,
      completed: first ? [...progress.completed, challengeId] : progress.completed,
    },
    eye,
    first,
  };
}

export function eyesText(progress, quest = QUEST) {
  return `Eyes of Ender: ${progress.eyes} / ${quest.eyesNeeded}`;
}

export function questDone(progress, quest = QUEST) {
  return progress.eyes >= quest.eyesNeeded;
}

// ------------------------------------------------------------ the battle

/**
 * A battle: who's in it (with the game mode and spawn point to give back afterwards),
 * who's down right now, and how it's going.
 */
export function newBattle(challengeId, players, tick) {
  const b = { challengeId, startTick: tick, stage: "countdown", players: {}, bossId: undefined, bossHealth: undefined };
  for (const p of players) b.players[p.id] = { id: p.id, name: p.name, mode: p.mode, spawn: p.spawn, down: false, left: false };
  return b;
}

/** A player died. Returns "lost" if everyone in the battle is down at the same time. */
export function playerDown(b, id) {
  const p = b.players[id];
  if (!p || b.stage !== "fight") return undefined;
  p.down = true;
  return allDown(b) ? "lost" : "down";
}

export function playerUp(b, id) {
  const p = b.players[id];
  if (p) p.down = false;
}

/** Players who leave the world don't count; if nobody's left, the battle is lost. */
export function playerLeft(b, id) {
  const p = b.players[id];
  if (p) p.left = true;
  return b.stage === "fight" && allDown(b) ? "lost" : undefined;
}

export function allDown(b) {
  const here = Object.values(b.players).filter((p) => !p.left);
  return here.length === 0 || here.every((p) => p.down);
}

/** The countdown: which number to show `ticks` after the start, or "FIGHT", or nothing. */
export function countdownAt(ticks, numbers) {
  if (ticks % 20 !== 0) return undefined;
  const i = ticks / 20;
  if (i < numbers.length) return String(numbers[i]);
  if (i === numbers.length) return "FIGHT";
  return undefined;
}

export function healthText(current, max) {
  const n = 10;
  const full = Math.max(0, Math.min(n, Math.ceil((current / max) * n)));
  return `§cWarden §4${"|".repeat(full)}§8${"|".repeat(n - full)} §f${Math.ceil(current)} / ${max}`;
}

/** The checklist count, like "Goals: 5 / 8". */
export function goalsText(result) {
  return `Goals: ${result?.done ?? 0} / ${result?.total ?? "?"}`;
}

/** Which goals just got done, and which just came undone. */
export function changes(before, goals) {
  const was = new Set(before);
  return {
    done: goals.filter((g) => g.done && !was.has(g.key)),
    undone: goals.filter((g) => !g.done && was.has(g.key)),
    now: goals.filter((g) => g.done).map((g) => g.key),
  };
}
