# Light+

Open **Escape → Graphics Enhanced → Light+** to preview and save lighting changes in-game.
Light+ can open this menu on its own. Other enabled Graphics Enhanced mods add their own tabs.
Indoor and outdoor ambient minimums have independent day and night values,
and blend at dawn and dusk. At 0% the map's own ambient light supplies the
baseline. The panel also controls the sun and moon, shadow strength and
softness, contact shadows, fixture lighting and glow, skills, and the clock.
These overrides are saved per client and server, and
**Reset to mod settings** restores the defaults set in the Mods tab.

The default mode replaces the map's baked ground lighting and baked sprite
shading. Sun and moon lighting uses the map's authored azimuth as its noon
reference and moves with the mod's hour setting. Switch off **Replace the
original baked lighting** to restore the original lightmap. In that mode,
real-time directional shadows keep the map direction and blend with the
existing ground lightmap.

The emitter catalog was expanded by surveying all 1,055 RSW world files in the installed GRF. It covers authored map lights, candle, torch,
brazier, street lamp, fireplace, chandelier and window meshes, and selected map
effects. Fixtures follow the rendered mesh positions. Indoor windows, including
verified window regions on terrain wall textures, pick up daylight. Terrain
walls participate in local-light shadow maps. Candles and modeled fire fixtures
have animated flame geometry. Fixtures have soft, depth-tested additive halos.
Window panes brighten in daylight and cast layered shafts toward the room.
Contact shadows use scene depth to ground nearby surfaces and props.
Directional shadow softness grows with the distance from the caster, and low
sunlight warms toward sunrise and sunset. Catalogued lamps and
ceiling fixtures glow on the original mesh, with atlas masks for verified
materials and a mesh-local glow for other models. Indoor fixtures take priority
for shadow maps, and nearby map lights provide a weaker fill in fixture-lit
rooms. Where no nearby source
reaches the room, a warm fill light is placed above the connected walkable
floor around the player. Outdoor terrain on cutaway interior maps is excluded.
A source stays eligible when its light reaches the camera view, including when
the fixture itself is off-screen. Eight local sources share the shadow budget.

Supported fire, ice, lightning, holy and arcane skills light the scene when
their client effects play. Recognized persistent areas including Firewall,
Fire Pillar, Ice Wall and Sanctuary emit light until their server units disappear.
Electrical skills draw sparks from the ground toward the caster during charge,
then send sparks outward from the blue-white impact flash. Generic
particle emitters with unidentified payloads and non-emissive effects such as
smoke or water do not automatically create light.

## In-game screenshots

Captured in an isolated desktop profile without a CRT filter.

Light+ alone in the desktop client.

![Graphics Enhanced with only the Light+ tab](docs/images/graphics-enhanced-light-alone.png)

Light+ and Textures+ sharing the menu and window.

![Graphics Enhanced with Light+ and Textures+ tabs](docs/images/graphics-enhanced-light-first.png)

[Textures+ loaded first](docs/images/graphics-enhanced-textures-first.png) ·
[Textures+ alone after disabling Light+](docs/images/graphics-enhanced-textures-alone.png)

## Install and restore

Use the ZIP in **Settings → Mods → Install from file**, or extract it as
`living-light` in the app's mods directory. Enable the mod and apply the change.
The Mods list uses the folder ID `living-light` so existing settings carry over.
When using Graphics+, set its shadows, contact occlusion and lamp glow to zero
to avoid applying overlapping effects.

The bridge in `tools/install-client-bridge.mjs` targets the Windows 1.8.5
client release. With the game closed, pass the runtime `dist/Web` directory
and a new backup directory. When upgrading an older Light+ bridge, pass
the unmodified 1.8.5 `dist/Web` as the third argument. The tool checks the
release anchors and backs up the existing client and model worker before
updating their plain and compressed copies. A
client update can replace the bridge. Without it, the mod retains the bake and
uses player-centred flashes for the player's damaging skills. To undo the
bridge, close the app and restore the six files from the installer backup to
the same runtime `dist/Web` directory. Keep that backup outside the mod folder.

Run `node --test tests/*.test.mjs` and `python tests/webgl.py` with Playwright
Chromium installed. Build the release ZIP with
`tools/package-release.ps1 -OutputDirectory <directory>`.
