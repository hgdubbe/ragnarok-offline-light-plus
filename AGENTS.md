# Working on Light+

[Module README](README.md) · [Suite modules](README.md#suite-modules)

**Install ID:** `eG-Light-plus` · **Effect settings:** Esc → Graphics Enhanced → Light+

**On this page:** [Choose the change point](#choose-the-change-point) · [Verify and deliver](#verify-and-deliver)

Work in this mod repository. The default branch is `main` on the private [Light+ Forgejo repository](https://git.miniserver.home.arpa/hen/ragnarok-offline-light-plus). Reuse the existing `Ragnarok` Hindsight bank at `https://hindsight-api.miniserver.home.arpa`.

## Choose the change point

| Change | Start here |
| --- | --- |
| Day and night lighting, scene setup, and skill event lifecycle | `client/index.js` |
| Fixture recognition, mesh anchors, indoor fill, windows, and map effects | `client/emitters.js` and `client/fixture-catalog.js` |
| Flames, glow, halos, and window shafts | `client/fixtures.js` |
| Electrical charge and impact particles | `client/electricity.js` |
| Caster selection, off-screen sources, and shadow passes | `client/shadows.js` and `client/scene-copy.js` |
| Controls, defaults, and saved overrides | `client/settings.js` and `mod.json` |
| Released-client hooks for baked light, native emitters, and skills | `tools/install-client-bridge.mjs` |

- Keep the install ID `eG-Light-plus`, tab ID `light-plus` and preference name `lighting` stable. Keep manifest defaults, input limits, live updates, persisted overrides, and reset in sync.
- Keep `client/graphics-enhanced.js` compatible with the shared v1 helper. Use `Symbol.for('ragnarok.graphics-enhanced.tabs.v1')` and `graphicsTab(api, id, title)`. Bundle all three button images. Suite mods are optional peers, and any enabled mod can create the menu.
- Anchor emitters to the light-producing part of the mesh. Check the face or atlas region, shadow casting, and lighting when the source is off-screen. Tie persistent skill lights to their server units and verify that expiration restores the lighting baseline.
- Keep bridge changes inside the installer and its tests. Test the clean Windows 1.8.5 bundle. Preserve the plain, Brotli and gzip files for rollback.

## Verify and deliver

From the repository root, run these commands with Node.js 22 or later and Python.

```powershell
node --test tests/*.test.mjs
python -m pip install playwright
python -m playwright install chromium
python tests/webgl.py
```

For bridge changes, also run `python tests/webgl.py <path-to-unmodified-Online.js>` against the released Windows 1.8.5 client bundle.

Use an isolated desktop profile and local world for native testing. Give the instance its own state and browser directories and unused ports. Verify that each listener belongs to the isolated instance before logging in. For menu changes, check Light+ with the other suite files absent, both registration orders with a second mod, the second mod alone, and all suite mods disabled. Change a control, relaunch, and reset. For renderer changes, exercise the affected map or skill and record the bridge mode.

Use the [installation guide](INSTALL.md) to stage and validate a build. Capture showcase PNGs in the actual desktop client with CRT filtering off. Wait at least two seconds after each warp or lighting change and hide the menu for scene screenshots. Save the images in `docs/images/` and record the map, time and bridge mode in the README.

Build with `tools/package-release.ps1`. Verify the `eG-Light-plus/` ZIP root, manifest, shared helper, three button images, and README image paths. Review staged files before committing. After pushing, independently compare the full destination ref from `git ls-remote` with the local ref.
