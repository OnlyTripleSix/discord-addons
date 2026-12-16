# Settings Pins

**Valenced for Android · v0.1.5-beta5 · Device-confirmed beta · by ItsTripleSix**

Put your frequently used plugin settings directly in the main Valenced settings section. Stop digging through the plugin manager every time you want to change something.

## Features

- Recognizes the TripleSix plugin collection, including Account Switcher, Purge Tools, Settings Pins, Quick Mock, Hidden Channels, AutoConvert, Fuck your suggestion and Six's QoL.
- Pin and unpin available settings pages using the **Pin / Pinned** buttons. Normal pinning does not require Developer Mode.
- Add a third-party plugin manually by its plugin ID and an optional display name.
- Separates plugins without available settings into an expandable list. A pin only appears in the main Valenced section when its target provides an accessible settings page.
- Preserves compatible saved pins and shortcut preferences from earlier versions; Account Switcher and Purge Tools retain their default pin choices unless changed.
- Protects core Valenced settings and the Six's QoL locked-settings shortcut.
- Shows tap, requested state, active state, saved state and shortcut-registration diagnostics. Save failures are displayed rather than silently undoing the change.
- Optional advanced discovery and management of supported independently registered shortcuts are available when Developer Mode exposes the necessary private APIs.

## Installation

Add or refresh the repository in Valenced:

`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

Or [download 0.1.5-beta5](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.settings-pins@0.1.5-beta5.zip) and install the ZIP through Valenced's plugin manager. Updating retains the same plugin ID and compatible settings.

1. Enable Settings Pins and open its settings.
2. Tap **Pin** beside a plugin with an available settings page.
3. Return to the main Valenced settings section to open the pinned shortcut.
4. Tap **Pinned** in Settings Pins to remove that shortcut.
5. For an unlisted third-party plugin, add its ID manually, then pin its settings when available.

Developer Mode can remain disabled for these steps.

## Developer Mode and limitations

Normal pinning uses Valenced's public settings API. Arbitrary third-party discovery and hiding independently registered shortcuts still depend on private registries exposed by Developer Mode. Those optional features remain available rather than being removed. A disabled or uninstalled plugin, or a plugin with no settings page, cannot provide an openable shortcut. Settings Pins does not create settings pages for other plugins. Client updates may require compatibility fixes.

## What's new in 0.1.5-beta5

- Expanded the known-plugin catalog, including AutoConvert and Six's QoL.
- Added manual plugin IDs and improved persistence, startup recovery and diagnostics.
- Fixed the plugin export so Valenced's loader can initialize it.
- Replaced problematic native switches with Pin / Pinned buttons.
- Fixed incorrect plugin targeting by binding each button to its own plugin ID.
- Moved unavailable settings entries out of the main list.
- Passed 434 local assertions covering lifecycle, storage, button events, stale callbacks and per-row identity. The user confirmed beta5 pinning worked on Android; this does not establish universal third-party compatibility.

Earlier v0.1.4 and other catalog versions remain available for rollback.

MIT License. Author: ItsTripleSix.
