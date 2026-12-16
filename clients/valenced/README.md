# Valenced plugins

Add this repository URL in Valenced's plugin manager:

`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

| Plugin | Version | Download |
| --- | --- | --- |
| Purge Tools | 0.1.1 | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.purge-tools@0.1.1.zip) |
| Settings Pins | 0.1.5-beta5 | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.settings-pins@0.1.5-beta5.zip) · [Guide](plugins/settings-pins/README.md) |
| Quick Mock | 0.1.0 | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.quick-mock@0.1.0.zip) |
| Hidden Channels | 0.1.0 | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.hidden-channels@0.1.0.zip) |
| AutoConvert | 0.1.0-beta17 | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.autoconvert@0.1.0-beta17.zip) · [Guide](plugins/autoconvert/README.md) |
| Fuck your suggestion | 0.1.0 | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.no-suggested-channels@0.1.0.zip) · [Guide](plugins/no-suggested-channels/README.md) |
| Six's QoL | 0.1.0-beta37 | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.six-qol@0.1.0-beta37.zip) · [Guide](plugins/six-qol/README.md) |

Fuck your suggestion removes Suggested channel sections across servers while keeping manually selected channels and server preferences intact. Enable it and forget about it; no settings or Developer Mode required. Disable it to restore native behavior. The final beta was confirmed working on-device.


**Six's QoL:** Collapse means collapse. Hide channels or entire categories, remove blocked/ignored messages and their replies independently, and optionally lock the filters behind randomized challenges. Can't keep your fucking hands off the drama? Impulse Control makes disabling the filters more work than it's worth. Includes account-specific preferences, adaptive challenges, persistent cooldowns and local statistics. Beta37 adds a reliability overhaul: coordinated channel visibility, unselected Community voice-preview hiding, automatic session recovery, cache repair, verified persistence and corrected unlock verification. Passed 265 local assertions; extended device testing is pending. No Developer Mode required. See the [full feature guide](plugins/six-qol/README.md) for setup and limitations.

AutoConvert provides configurable two-way conversions for explicitly saved friends, including native Discord timestamps, regional measurements, and optional exchange rates. See the [setup and feature guide](plugins/autoconvert/README.md). Developer Mode is not required by AutoConvert or by pinning its settings in Settings Pins 0.1.5-beta5.

Purge Tools opens a complete preview-and-cleanup panel, with per-target filters, pinned/media protection, reaction scopes, pacing, reports, and account-specific checkpoints. Start and saved-job Resume require confirmation on the phone. Automatic resume stays disabled. No top confirmation banner is shown.

Settings Pins 0.1.5-beta5 puts selected plugin settings in the main Valenced section. Pin your own plugins (including AutoConvert and Six's QoL) or manually add third-party IDs without Developer Mode. Includes immediate Pin / Pinned buttons, protected core shortcuts, persistent preferences and diagnostics. Automatic arbitrary third-party discovery and management of independently registered shortcuts still require Developer Mode. Beta5 pinning was confirmed working on Android. See the [feature guide](plugins/settings-pins/README.md).

Quick Mock adds **Mock** to a text message's long-press menu. By default, it puts alternating-case text into the chat input for review. Use **`/mock message:Test text`** for typed text, or reply to a text message and send **`/mock`** without an argument. Slash commands send the result. The saved **Long-press sends immediately** option is OFF by default. Quick Mock requires **Coco's Command Lib 2.x** from Valenced's community catalog; keep that library enabled. Composer retries, clipboard fallback, and usage help are included.

Hidden Channels shows inaccessible server channel rows and their real names when Discord has supplied that metadata. It preserves category collapse behavior and leaves server permissions unchanged. Names absent from Discord's local data remain unavailable; this plugin does not grant access to hidden messages. Enable it and open a server's channel list. Its settings include **Inspect hidden channel state**. Disabling the plugin restores the original channel-row visibility.

These packages use the official Valenced API and were tested on Valenced 1.3.0 / Discord 352.6 Alpha. Client updates can require plugin updates. Existing plugin IDs and storage are retained when updating from the private test builds.

Purge Tools permanently deletes the confirmed selection. Discord can restrict automated or abusive activity. Use at your own risk. No password or token is requested or stored by these plugins.

MIT License. Author: ItsTripleSix.
