# Bender Boxing add-on source

- `BenderBoxing_BP/`: behavior pack
  - `scripts/training.js`: the training rules: bags, gloves, points, levels and combos,
    plus the muscles (`buffScales`), faster mining (`hasteFor`) and the Power Punch
    (`powerShape`, `punchCells`, and `NATURAL`: the natural blocks it can break, what each
    drops and the pickaxe it needs). No Minecraft imports, so it can be run and checked
    outside the game
  - `scripts/main.js`: counts punches on the bags, gives the extra hearts (a health
    boost effect that is put back after milk, death or rejoining), the faster mining
    (Haste, kept topped up the same way), the muscles and the Power Punch, swings the bags,
    sets bags up and packs them away, gives gloves extra punch against monsters,
    adds item descriptions and hands out the welcome gifts
  - `entities/punching_bag.json`: the bag (one entity; the `bender:material` property
    says which of the 5 bags it is)
  - `items/`: 3 pairs of gloves (held in either hand or worn in the chestplate slot)
    and 5 bag kits
- `BenderBoxing_RP/`: resource pack: the bag model, its 5 textures and swing
  animations, the glove model (an attachable that follows the player's arms), icons, and
  `animations/buff.animation.json`: the muscles, one animation per level

## Muscles and powers

| Level | Hearts | Muscles (at level 5) | Mining | Power Punch |
|---|---|---|---|---|
| 1 | 12 | a little bigger | Haste I | – |
| 2 | 14 | bigger | Haste I | – |
| 3 | 16 | big | Haste II | 3 blocks (the one you punch and the ones above and below) |
| 4 | 18 | bigger | Haste II | 5 blocks (a plus) |
| 5 | 20 | chest 1.3x wider and 1.35x deeper, arms about 1.6x thicker, legs 1.15x | Haste III | 9 blocks (3 x 3) |

- **Muscles**: `player.playAnimation()` plays `animation.bender_boxing.buff_<level>` on its
  own controller (`bender_boxing_buff`). It scales the `body`, arm and leg bones of the
  vanilla player model; the head is scaled back so it stays normal, and in first person
  nothing changes. Everyone in the world sees it. It's sent again on joining, respawning,
  changing dimension, when someone else joins, and every 10 seconds (so players who join
  later or come back into view see it). No player files are changed.
- **Power Punch**: from level 3, in survival, **punching** a block from the `NATURAL` list
  with an empty hand or boxing gloves (`entityHitBlock`) smashes it straight away, with
  the natural blocks around it (facing you: up and down and side to side, or flat on the
  floor when you look down). Mining one with a tool (`playerBreakBlock`) breaks the blocks
  around it too. The punch is as strong as a diamond pickaxe (`punchTier`), so everything
  drops what it would with the right pickaxe (if your tool was too weak for the block you
  mined, the punch drops it instead). Building blocks are never broken. Sneak, or hold a
  tool or a block, to mine one block as normal.
- The muscle sizes are `BUFF` in `training.js`. After changing them, rebuild the animations
  so they match (they're one file of numbers, one animation per level).

## Training

| Bag | Trains you up to | Hearts | Points per punch |
|---|---|---|---|
| Hay | level 1 | 12 | 1 |
| Leather | level 2 | 14 | 2 |
| Iron | level 3 | 16 | 3 |
| Diamond | level 4 | 18 | 4 |
| Netherite | level 5 | 20 | 5 |

Levels need 100, 400, 1000, 2000 and 3500 points in total. Pro Gloves train 1.5x
faster and Champion Gloves 2x. 5 punches in a row (no more than 1.5 seconds apart)
make a combo worth 1.5x, 10 in a row 2x. Punches less than a quarter of a second
apart don't count. Progress is saved on the player as the dynamic property
`bender:boxing_points`.

The download page links to `../BenderBoxing.mcaddon`. After changing anything here, rebuild it:

```bash
cd bender-boxing/addon
rm -f ../BenderBoxing.mcaddon
zip -qrX ../BenderBoxing.mcaddon BenderBoxing_BP BenderBoxing_RP -x '*.DS_Store'
```

When you ship a change, bump `version` in both `manifest.json` files (and the
dependency version in the behavior pack manifest), or Minecraft will keep the old copy.
Pack names end in the version (like `Bender Boxing v1.1.1`): Minecraft keeps old copies of a
pack next to new ones, and this is how you tell them apart. Keep the name in step with `version`.

Target: Minecraft Bedrock 1.21.110 or newer, Script API `@minecraft/server` 2.2.0
(stable, no experiments needed).
