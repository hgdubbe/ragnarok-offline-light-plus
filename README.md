# Living Light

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
have animated flame geometry. Fixtures have soft, depth-tested halos. Window panes
brighten in daylight and cast faint shafts toward the room. Catalogued lamps and
ceiling fixtures glow on the original mesh, with atlas masks for verified
materials and a mesh-local glow for other models. Indoor fixtures take priority
for shadow maps, and nearby map lights provide a weaker fill in fixture-lit
rooms. Where no nearby source
reaches the room, a warm fill light is placed above the connected walkable
floor around the player. Outdoor terrain on cutaway interior maps is excluded. The eight closest
relevant sources share the shadow budget.

Supported fire, ice, lightning, holy and arcane skills light the scene when
their client effects play. Recognized persistent areas including Firewall,
Fire Pillar, Ice Wall and Sanctuary emit light until their server units disappear.
Electrical skills draw sparks from the ground toward the caster during charge,
then send sparks outward from the blue-white impact flash. Generic
particle emitters with unidentified payloads and non-emissive effects such as
smoke or water do not automatically create light.

When using Graphics+, set its shadows, contact occlusion and lamp glow to zero.

The bridge in `tools/install-client-bridge.mjs` targets the Windows 1.8.5
client release. With the game closed, pass the runtime `dist/Web` directory
and a new backup directory. When upgrading an older Living Light bridge, pass
the unmodified 1.8.5 `dist/Web` as the third argument. The tool checks the
release anchors and backs up the existing client and model worker before
updating their plain and compressed copies. A
client update can replace the bridge. Without it, the mod retains the bake and
uses player-centred flashes for the player's damaging skills.

Run `node --test tests/*.test.mjs` and `python tests/webgl.py` with Playwright
Chromium installed.
