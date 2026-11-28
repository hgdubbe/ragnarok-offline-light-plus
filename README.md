# Living Light

The default mode replaces the map's baked ground lighting and baked sprite
shading. Sun and moon lighting uses the map's authored azimuth as its noon
reference and moves with the mod's hour setting. Switch off **Replace the
original baked lighting** to restore the original lightmap. In that mode,
real-time directional shadows keep the map direction and blend with the
existing ground lightmap.

Nearby authored map lights and recognised torch effects light ground and
models. The eight closest relevant fixtures share the lighting budget, each
with a six-face shadow map. The client exposes static map models as shadow
casters. Skill effects light the surroundings at their scheduled position and
time. Lightning Bolt and Thunder Storm use a bright blue-white flash.

When using Graphics+, set its shadows, contact occlusion and lamp glow to zero.

The bridge in `tools/install-client-bridge.mjs` targets the Windows 1.8.5
client release. With the game closed, pass the runtime `dist/Web` directory
and a new backup directory. The bridge checks the release anchors, backs up
the original plain and compressed files, then updates the runtime copies. A
client update can replace the bridge. Without it, the mod retains the bake and
uses player-centred flashes for the player's damaging skills.

Run `node --test tests/*.test.mjs` and `python tests/webgl.py` with Playwright
Chromium installed.
