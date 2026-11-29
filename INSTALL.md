# Install Light+

[Module README](README.md) · [Suite modules](README.md#suite-modules)

**Install ID:** `eG-Light-plus` · **Effect settings:** Esc → Graphics Enhanced → Light+

**On this page:** [Install or update from the app](#install-or-update-from-the-app) · [Install from a checkout or automate a test install](#install-from-a-checkout-or-automate-a-test-install) · [Optional full-lighting bridge on Windows 1.8.5](#optional-full-lighting-bridge-on-windows-185)

Light+ requires Ragnarok Offline 1.8.5 or newer. It is disabled by default. Textures+ and other Graphics Enhanced mods are optional.

## Install or update from the app

1. Get `light-plus-<version>.zip` from [Forgejo Releases](https://git.miniserver.home.arpa/hen/ragnarok-offline-light-plus/releases) or build it from this checkout.
2. Open **Settings → Mods → Install from file** and select the ZIP.
3. Enable **eG-Light-plus**, apply the change, and reopen the game when prompted.
4. Open **Esc → Graphics Enhanced → Light+**. **Reset to mod settings** restores this installation’s defaults. Saved overrides carry over on update.

To disable **eG-Light-plus**, switch it off in **Settings → Mods**, apply the change, and reopen the game. Other enabled Graphics Enhanced mods keep their tabs.

## Install from a checkout or automate a test install

Run this from the Light+ repository root in PowerShell.

```powershell
.\tools\package-release.ps1 -OutputDirectory "$env:TEMP\light-plus-release"
```

The script creates `light-plus-<version>.zip` with one top-level `eG-Light-plus` directory. Use a fresh output directory for another build of the same version.

For a manual install, close the target game client and extract the ZIP into its `state\mods` directory. The manifest should be at `state\mods\eG-Light-plus\mod.json`. On a default Windows install, the mods directory is `%APPDATA%\Ragnarok Offline\state\mods`. Before replacing an existing installation, back up its mod directory outside `state\mods`. Keep the directory name `eG-Light-plus` so settings carry over.

For an agent or scripted install, point the CLI and desktop launch at the same authorized world. Stage the ZIP in an isolated world first. Use the stack binary from that world's runtime.

```powershell
$world = 'C:\path\to\your\isolated\world'
$env:RAGNAROK_OFFLINE_HOME = $world
$env:RAGNAROKMAC_STATE = Join-Path $world 'state'
$stack = Join-Path $world 'runtime\bin\ragnarok-stack.exe'
$mod = Join-Path $env:RAGNAROKMAC_STATE 'mods\eG-Light-plus'
& $stack mod-check $mod
if ($LASTEXITCODE -ne 0) { throw 'Light+ validation failed' }
& $stack mod-enable eG-Light-plus
if ($LASTEXITCODE -ne 0) { throw 'Light+ could not be enabled' }
```

Reopen the isolated desktop client and verify **Esc → Graphics Enhanced → Light+**. Use `mod-disable eG-Light-plus` against the same world to turn it off. Leave the user's running client alone during automation unless they request a restart.

## Optional full-lighting bridge on Windows 1.8.5

Stock-client mode retains the original bake and uses player-centred flashes for the player's damaging skills. The optional bridge enables baked-light replacement, native fixture and effect metadata, and event-based skill light placement. Try it on the exact supported release in an isolated client first.

1. Close the target client. Locate its released `runtime\vendor\roBrowserLegacy\dist\Web` directory.
2. Run the installer from the checkout or the extracted `eG-Light-plus` directory with Node.js. Choose a new backup directory whose parent already exists, outside the mod and runtime directories.

   ```powershell
   node .\tools\install-client-bridge.mjs 'C:\path\to\runtime\vendor\roBrowserLegacy\dist\Web' 'C:\backups\light-plus-before-bridge'
   ```

3. Reopen the game with Light+ enabled. **Replace the original baked lighting** in the in-game Light+ tab controls the baked-light replacement.
4. When upgrading an older bridge, pass the unmodified Windows 1.8.5 `dist\Web` directory as the third argument. An app update can replace the bridge. If the bundle is rejected, stock-client mode is still available.

To remove the bridge, close the target client and restore the six files from its installer backup to the same `dist\Web` directory. These are `Online.js` and `ThreadEventHandler.js`, plus their `.br` and `.gz` variants. Restore the backup that matches the runtime version.
