# Bender Forge add-on source

These two folders are the Minecraft Bedrock add-on:

- `BenderForge_BP/`: behavior pack (items, recipes, and `scripts/main.js` for the special powers)
  - `scripts/lava.js`: the Lava Sword's rules: the 3-swing combo (slash left, slash right,
    LAVA SLAM; tap within 1.5 seconds to keep it going), the swing animations' keyframes,
    where the lava trail goes, and which monsters each swing hits (no Minecraft imports,
    so it can be tested outside the game)
- `BenderForge_RP/`: resource pack (textures), plus the Lava Sword's 3D model
  (`models/entity/lava_sword.geo.json`, held like the Star Knights blades), its 4 flowing
  lava textures (`textures/entity/forge/`), the attachable and render controller that
  shows it in your hand, the swing animations (`animations/lava_sword.animation.json`,
  made from the keyframes in `lava.js`, played on the player with `playAnimation`), and
  the lava trail and burst particles

The Lava Sword swing animations use vanilla's numbers: arm x -90 points forward, -180 up;
y turns toward the player's right; body x leans forward. Each swing also has a smaller
first-person version. The left and right slashes are diagonal cuts because a held sword
sticks straight out of the fist.

The download page links to `../BenderForge.mcaddon`, which is a zip of both folders. After changing anything here, rebuild it:

```bash
cd bender-forge/addon
rm -f ../BenderForge.mcaddon
zip -qrX ../BenderForge.mcaddon BenderForge_BP BenderForge_RP -x '*.DS_Store'
```

When you ship a change, bump `version` in both `manifest.json` files (and the
dependency version in the behavior pack manifest), or Minecraft will keep the old copy.
Pack names end in the version (like `Bender Forge v1.1.0`): Minecraft keeps old copies of a
pack next to new ones, and this is how you tell them apart. Keep the name in step with `version`.

Target: Minecraft Bedrock 1.21.110 or newer, Script API `@minecraft/server` 2.2.0 (stable, no experiments needed).
