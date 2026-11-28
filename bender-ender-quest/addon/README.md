# Bender Ender Quest

Build a challenge in **creative**, then fight it together in **survival**. Every challenge
you win puts an **Eye of Ender** in its reward chest. Collect 12, open the End portal, beat
the Ender Dragon, and go find an Elytra in the End cities!

**Challenge 1: The Warden Arena.** Build an outdoor arena with two climbing towers, then
fight the Warden there, grappling from tower to tower.

## Install it

1. You need **Minecraft Bedrock 1.21.120 or newer**.
2. Download `BenderEnderQuest.mcaddon` and open it (on an iPad: Files app → Downloads →
   tap it). Minecraft says **Successfully imported**.
3. In the world's settings, under **Behavior Packs**, activate **Bender Ender Quest** and
   **Bender Power Suits** (that's where the grappling hook comes from).
4. Join the world. You get the **Challenge Book** and the **Challenge Kit**.

## Build the arena (creative)

The Challenge Kit has special blocks that show where things go:

| Block | Where it goes |
| --- | --- |
| **Arena Center** (gold target) | On the ground in the middle of the arena |
| **Tower Base** ×2 (blue ladder) | Where each tower goes, inside the arena |
| **Warden Gate** (dark arch) | On the ground in the gap in the wall where the Warden comes in |

Then build around them. The goals (all the numbers can be changed in `scripts/config.js`):

1. **Arena floor and walls**: walls all the way round, at least 30 × 30 inside, 6 blocks tall
2. **Tower 1** and **Tower 2**: 15 blocks tall, with ladders or vines to climb up
3. **Grapple gap**: the towers 12 to 24 blocks apart, so you need the grappling hook
4. **Warden Gate**: a gap in the wall at least 3 wide and 4 tall
5. **Reward chest**: an ordinary chest on top of a tower (the Eye of Ender goes in here)
6. **Open sky**: no roof!

## Check your progress

- Tap the **Challenge Book** any time. Every goal has a tick or a circle and a count, like
  *Tower 1: 9 / 15 tall*. Tap a goal to see how to finish it.
- Or type `/bender:checklist` in chat.
- The add-on re-checks by itself a second after you build or break something near the
  arena. When a goal is done, you get a title, a sound and sparkles. Break something and
  the goal unticks.
- When everything is done: **ARENA COMPLETE! Invite Dad to join for the battle!**

## The battle (survival, together)

1. Dad joins the world.
2. Tap the **Challenge Book** and press **Start the Battle!** (or tap the Warden Gate block).
   It only works when the arena is complete.
3. Everyone switches to survival, goes to the top of the towers, and gets a starter kit:
   a bow, arrows, food and the grappling hook. Then: **3... 2... 1... FIGHT!**
4. The Warden comes in through the gate. Its sonic boom goes through walls, so keep moving
   and grapple between the towers! The Warden starts with **250 health** (vanilla is 500).
5. **If you die**, you keep your things and come back outside the arena. Run back in through
   the gate, or tap the Challenge Book and **Jump back in!**
6. The battle is only lost if **everyone is down at the same time**. Then try again from the
   Challenge Book.
7. **Beat the Warden**: VICTORY, fireworks, and an **Eye of Ender** in the reward chest.
   The book shows *Eyes of Ender: 1 / 12*.

After the battle everyone goes back to the game mode they had before, and Keep Inventory
goes back to how it was. Winning a challenge again is just for fun: one Eye per challenge.

## Change the settings

Everything is in **`BenderEnderQuest_BP/scripts/config.js`**: the arena size, wall and tower
heights, tower gap, gate size, sky, how often it checks, the Warden's health, Keep
Inventory, the starter kit and the Challenge Kit. Change a number, then rebuild:

```bash
cd bender-ender-quest/addon
rm -f ../BenderEnderQuest.mcaddon
zip -qrX ../BenderEnderQuest.mcaddon BenderEnderQuest_BP BenderEnderQuest_RP -x '*.DS_Store'
```

When you ship a change, bump `version` in both `manifest.json` files (and the dependency
version in the behavior pack manifest). The pack names end in the version (`Bender Ender
Quest v1.0.0`), and `PACK_VERSION` in `scripts/main.js` (announced in chat when you join)
must match.

## Add Challenge 2, 3, ...

See `scripts/challenges/index.js`. Each challenge has its own settings in `config.js`, its
own marker blocks, a `check` that returns its goals, and a battle. The checklist, the
celebrations, the battle, progress and the Eyes of Ender all work the same for every
challenge.

## What's inside

- `BenderEnderQuest_BP/`: behavior pack
  - `scripts/config.js`: every number and kit
  - `scripts/quest.js`: the series (Eyes of Ender, saved in the world) and the battle rules
  - `scripts/challenges/warden_arena.js`: the Warden Arena checks. It floods the inside of
    the arena from the Arena Center to find holes, the size and the floor, walks out to the
    walls to measure them, and checks the towers, ladders, gate, chest and sky around the
    marker blocks.
  - `scripts/main.js`: marker blocks, re-checking (spread over a few ticks so it doesn't lag),
    the Challenge Book, celebrations, `/bender:checklist`, and the battle
  - `blocks/`: Arena Center, Tower Base, Warden Gate; `items/`: the Challenge Book
- `BenderEnderQuest_RP/`: resource pack: block and book textures, checklist icons, sparkle
  and firework particles
- `TESTING.md`: a checklist to try in a test world first

Script API `@minecraft/server` 2.2.0 and `@minecraft/server-ui` 2.0.0 (stable, no
experiments needed). The vanilla Warden isn't changed; only its starting health is set.
