# Light+

Part of the **Graphics Enhanced** suite for Ragnarok Offline.

## Overview

Light+ adds real-time lighting to Ragnarok Offline. Daylight changes the length and direction of shadows outdoors. Indoors, lanterns and candles light nearby surfaces, and windows admit daylight. Supported skills add short flashes or sustained light for the lifetime of the effect.

**Ragnarok Offline 1.8.5 or newer** · **Esc → Graphics Enhanced → Light+** · **Install ID `eG-Light-plus`**

[Download the mod ZIP](https://git.miniserver.home.arpa/hen/ragnarok-offline-light-plus/releases) · [Installation and rollback](INSTALL.md) · [Contributor and agent instructions](AGENTS.md)

![Daylight shining through Payon windows, with illuminated paper lanterns and furniture shadows](docs/images/payon-daylight.png)

*Payon interior (`payon_in01`) at 13:00. Light from the windows reaches the floor and furniture.*

<a id="what-light-does"></a>
### What Light+ does

Light+ changes how maps and spell effects are lit. You can set a brighter minimum for dark rooms or outdoor maps at night, soften shadows, and preview a specific hour without leaving the game.

- **Day and night.** The sun follows the map's authored direction at noon. Directional shadows soften with caster distance, and contact shadows help ground objects.
- **Fixtures and windows.** Recognized lanterns, candles, chandeliers and other fixtures glow on the original mesh. Nearby lights can still affect the scene when their source leaves the screen. Indoor window shafts fade as daylight falls.
- **Skill lighting.** Supported fire, ice, lightning, holy and arcane effects light the scene. Lightning adds inward charge sparks and outward impact sparks. Persistent effects such as Firewall, Ice Wall and Sanctuary stop lighting the scene when their server units disappear.
- **Live controls.** Set separate indoor and outdoor brightness floors for day and night. Adjust shadow strength and softening, contact shadows, fixture lighting and glow, skill lighting, and the clock. The values save per client and server.

#### What each install mode includes

| Standard mod ZIP | With the optional Windows 1.8.5 bridge |
| --- | --- |
| Real-time lighting and controls over the original map bake | Switch off the original baked ground lighting and sprite shading |
| Map lights and fixtures exposed by the stock client | Additional fixture, window, and effect data from the native map and mesh loaders |
| Player-centred flashes for the player's damaging skills | Skill lights positioned at casts, impact points, and supported persistent effects |

The showcase scenes use the bridge. [Bridge setup and rollback](INSTALL.md#optional-full-lighting-bridge-on-windows-185)

<a id="in-game-showcase"></a>
### In-game showcase

![Outdoor and indoor Light+ scenes, including cool outdoor light and warm interiors.](docs/images/light-showcase.gif)

Outdoor and indoor Light+ scenes, including cool outdoor light and warm interiors.

*The GIF cycles through captured screenshots; it is not gameplay video.*


The scene captures below and the Payon daylight image above use the optional bridge in the Windows 1.8.5 desktop client. All screenshots were captured in an isolated profile with CRT filtering off.

![Prontera in afternoon sunlight, with long shadows cast across the cobblestones](docs/images/prontera-afternoon.png)

*Prontera (`prontera`) at 15:00. The banners and nearby structures cast shadows onto the plaza.*

![The same Payon room at night, with dark windows and lit hanging lanterns](docs/images/payon-lanterns-at-night.png)

*Payon interior (`payon_in01`) at 22:00. The window shafts are gone and the lanterns still light the room.*

[See the projected tree shadows south of Prontera at 17:00 (`prt_fild08`).](docs/images/prontera-field-late-day.png)

#### Graphics Enhanced

![Light+ and Textures+ tabs in one Graphics Enhanced window, with Light+ ambient controls selected](docs/images/graphics-enhanced-light-first.png)

[Light+ alone](docs/images/graphics-enhanced-light-alone.png) · [Textures+ loaded first](docs/images/graphics-enhanced-textures-first.png) · [Textures+ alone after disabling Light+](docs/images/graphics-enhanced-textures-alone.png)

## Requirements

Ragnarok Offline **1.8.5 or later**. Renewal and Pre-Renewal. The optional Windows lighting bridge is needed for baked-light replacement. See the installation guide before changing the runtime.

## Install and update

1. Quit Ragnarok Offline before replacing an existing package. Back up the old folder outside `state/mods`.
2. Put the package in `%APPDATA%/Ragnarok Offline/state/mods/eG-Light-plus/` on Windows, with `mod.json` directly inside.
3. Open **Settings → Mods**, enable `eG-Light-plus`, and apply. Use the launcher to install, enable, disable, or remove the mod; effect settings are only available in game.

<a id="install-and-play"></a>
### Install and play

1. Download `light-plus-<version>.zip` from [Forgejo Releases](https://git.miniserver.home.arpa/hen/ragnarok-offline-light-plus/releases).
2. Choose **Settings → Mods → Install from file**, select the ZIP, enable **eG-Light-plus**, and apply the change.
3. Reopen the game and choose **Esc → Graphics Enhanced → Light+**.

Light+ creates Graphics Enhanced on its own. With Textures+ or another compatible mod enabled, the same menu and window gain a tab for each mod. **Reset to mod settings** restores this installation’s defaults. A brightness floor of 0% uses the map's ambient light.

## In-game controls

Open **Esc → Graphics Enhanced → Light+**. Enabled suite modules share one window, with one tab per module. Settings belong to the game profile, not the launcher.

Adjust ambient floors, sunlight and moonlight, shadows, fixture glow, skill lighting, and time of day. The **Replace the original baked lighting** switch requires the optional bridge and takes effect after reopening the game.

## Troubleshooting

If the tab is missing, confirm `eG-Light-plus` is enabled, then reopen the game. If baked-light replacement is unavailable, check whether the optional Windows lighting bridge is installed. Changing that switch requires reopening the game.

## Suite modules

[Details+](https://git.miniserver.home.arpa/hen/ragnarok-offline-details-plus) | **Light+** | [Textures+](https://git.miniserver.home.arpa/hen/ragnarok-offline-textures-plus) | [Weather+](https://git.miniserver.home.arpa/hen/ragnarok-offline-weather-plus) | [Wildlife+](https://git.miniserver.home.arpa/hen/ragnarok-offline-wildlife-plus) | [Picture Controls+](https://git.miniserver.home.arpa/hen/ragnarok-offline-picture-controls-plus)

## Documentation

[Agents](AGENTS.md) · [Install](INSTALL.md)

<a id="develop-or-package"></a>
### Develop or package

See [AGENTS.md](AGENTS.md) for code entry points, integration contracts, and the desktop verification checklist. The [installation guide](INSTALL.md#install-from-a-checkout-or-automate-a-test-install) includes build and scripted install commands.

[GPL-3.0 license](LICENSE)
