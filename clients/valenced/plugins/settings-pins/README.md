# Settings Pins

**Valenced for Android · v0.1.5-beta6 · Device-confirmed beta · by ItsTripleSix**

Put frequently used plugin settings directly in the main Valenced settings section. Stop digging through the plugin manager every time you want to change something.

## Features

- Automatically discovers installed plugins, including unfamiliar third-party and sideloaded plugins, using Valenced's installed-plugin list. No Developer Mode or plugin-specific integration is required for this discovery path.
- Pin and unpin available settings pages using **Pin / Pinned** buttons.
- Newly installed plugins can be discovered when the catalog is refreshed. Manual plugin ID entry and the known-plugin fallback remain available if the installed-plugin list cannot be read.
- Separates plugins without available settings into an expandable list. A pin only appears in the main Valenced section when its target provides an accessible settings page.
- Preserves compatible saved pins and shortcut preferences from earlier versions; Account Switcher and Purge Tools retain their default pin choices unless changed.
- Protects core Valenced settings and the Six's QoL locked-settings shortcut.
- Provides tap, requested state, active state, saved state and shortcut-registration diagnostics. Save failures are displayed rather than silently undoing the change.
- Optional management of supported independently registered shortcuts remains available when Developer Mode exposes the necessary private settings registry.

## Installation

Add or refresh the repository in Valenced:

`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

Or [download 0.1.5-beta6](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.settings-pins@0.1.5-beta6.zip) and install the ZIP through Valenced's plugin manager. Updating retains the same plugin ID and compatible settings.

1. Enable Settings Pins and open its settings.
2. Tap **Pin** beside a discovered plugin with an available settings page.
3. Return to the main Valenced settings section to open the pinned shortcut.
4. Tap **Pinned** in Settings Pins to remove that shortcut.
5. If discovery is unavailable, use manual plugin ID entry.

Developer Mode can remain disabled for normal discovery and pinning.

## Compatibility and limitations

Discovery uses Valenced's native installed-plugin list, verified against the 1.3.0 source, and normal pinning uses its public settings API. The native list is an internal implementation detail, so compatibility with future client versions is not guaranteed. Manual entry and known-plugin fallback remain available. Hiding independently registered shortcuts still requires the private settings registry exposed by Developer Mode. A plugin without an accessible settings page cannot provide an openable pin. Settings Pins does not create settings pages for other plugins.

## What's new in 0.1.5-beta6

- Automatically discovers unfamiliar installed plugins without hardcoding their IDs.
- Does not require Developer Mode for normal discovery and pinning.
- Retains beta5's pin buttons, saved preferences, protected shortcuts and diagnostics.
- Tested against the actual Valenced loader and the unlisted Six's Arcade manifest, plus unrelated plugin fixtures. All 104 local assertions passed, including discovery, pinning, opening, restart persistence, failure handling and cleanup.
- User confirmed the new build works on Android. Universal compatibility with every third-party plugin is not claimed.

## Earlier improvements (beta1–5)

- Expanded known-plugin fallback and manual plugin ID support.
- Fixed the plugin export and improved startup recovery and persistence.
- Replaced problematic native switches with Pin / Pinned buttons and corrected per-row plugin targeting.
- Moved unavailable settings entries out of the main list.
- Beta5 passed 434 local assertions and was confirmed working on Android.

Earlier beta5 and v0.1.4 packages remain available for rollback.

MIT License. Author: ItsTripleSix.
