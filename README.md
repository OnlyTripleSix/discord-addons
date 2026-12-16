# Discord Add-ons by TripleSix

Plugins for **BetterDiscord on desktop** and **Valenced on Android**.

[BetterDiscord](#betterdiscord) · [Valenced](#valenced) · [Downloads](https://github.com/OnlyTripleSix/discord-addons/releases/latest)

## BetterDiscord

| Plugin | Version | What it does | Install |
| --- | --- | --- | --- |
| **Purge Tools** | **1.0.0** | Previewed cleanup with filters, media protection, pacing, reports, and resume checkpoints. | [Plugin file](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/betterdiscord/plugins/purge-tools/PurgeTools.plugin.js) · [Guide](clients/betterdiscord/plugins/purge-tools/README.md) |
| **Quick Mock** | **1.0.0** | Right-click Mock, typed /mock, or reply /mock; composer review by default. | [Plugin file](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/betterdiscord/plugins/quick-mock/QuickMock.plugin.js) · [Guide](clients/betterdiscord/plugins/quick-mock/README.md) |
| **Hidden Channels** | **1.0.0** | Locked channel rows and cached metadata, with a channel-info view and unchanged server permissions. | [Plugin file](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/betterdiscord/plugins/hidden-channels/HiddenChannels.plugin.js) · [Guide](clients/betterdiscord/plugins/hidden-channels/README.md) |

**Install:** save each .plugin.js file in **Settings → BetterDiscord → Plugins → Open Plugins Folder**, then enable it. Each plugin is independent.

[Mock + Hidden Channels ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/BetterDiscord-Mock-HiddenChannels-1.0.0.zip) · [Purge Tools ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/PurgeTools-BetterDiscord-1.0.0.zip) · [BetterDiscord installation and usage](clients/betterdiscord/README.md)

## Valenced

Add this URL to Valenced's plugin repositories:

`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

| Plugin | Version | What it does | Download |
| --- | --- | --- | --- |
| **Purge Tools** | **0.1.1** | Previewed message/reaction cleanup with filters, media protection, pacing, reports, and confirmed resume. | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.purge-tools@0.1.1.zip) |
| **Settings Pins** | **0.1.5-beta6** | Automatically discover installed plugins and pin settings without Developer Mode; optionally manage existing shortcuts. | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.settings-pins@0.1.5-beta6.zip) · [Guide](clients/valenced/plugins/settings-pins/README.md) |
| **Quick Mock** | **0.1.0** | Mock a message from its long-press menu, typed text, or a reply using `/mock`. | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.quick-mock@0.1.0.zip) |
| **Hidden Channels** | **0.1.0** | Show hidden channel rows and names available in Discord's local data. | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.hidden-channels@0.1.0.zip) |
| **AutoConvert** | **0.1.0-beta17** | Friend-specific time, unit and currency conversions with local previews and optional outgoing sharing. | [ZIP](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.autoconvert@0.1.0-beta17.zip) · [Guide](clients/valenced/plugins/autoconvert/README.md) |
| **Fuck your suggestion** | **0.1.0** | Removes Suggested channels across servers without changing your selected channels. | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.no-suggested-channels@0.1.0.zip) · [Guide](clients/valenced/plugins/no-suggested-channels/README.md) |
| **Six's QoL** | **0.1.0-beta37** | Strict collapse and voice-preview hiding, reliable channel/category hiding, blocked/ignored message and reply filters, and optional Impulse Control (reliability beta). | [ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.six-qol@0.1.0-beta37.zip) · [Guide](clients/valenced/plugins/six-qol/README.md) |

[Valenced installation and usage](clients/valenced/README.md)

## Updates and support

Use the build for your client. When updating BetterDiscord Purge Tools, replace its plugin file and keep its configuration file. Valenced packages retain the same plugin IDs as their accepted test builds.

For a problem, include the plugin version, client version, and error or sanitized report. Never post passwords, tokens, or message content.

## Purge Tools notice

Purge Tools permanently removes the messages/reactions you confirm. Preview scans without deleting anything. Discord may restrict accounts for activity it considers automated or abusive. Use at your own risk; the author is not responsible for account restrictions, suspensions, or bans.

## License

[MIT License](LICENSE). Author: **ItsTripleSix**. Discord is a trademark of Discord Inc.; this project is independent and unaffiliated.
