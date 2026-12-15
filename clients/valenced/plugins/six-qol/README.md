# Six's QoL

**Valenced · v0.1.0-beta19 · Development beta · by ItsTripleSix**

A modular collection of local Discord quality-of-life improvements. Each feature has its own settings submenu and toggle. Developer Mode is not required.

## Strict Category Collapse

- Prevent ordinary unread activity from forcing channels out of collapsed categories.
- Expand categories normally to view channels and unread indicators.
- Designed to preserve channels with mentions and the currently selected channel; the live mention exception still needs verification.
- Existing cached lists may need an initial expand/collapse.

## Custom Channel Hiding

- Long-press a channel or category and choose Hide Channel or Hide Category.
- Hide an entire category, including its header and children, or hide individual channels.
- Works independently of mute settings and Discord's channel-follow preferences.
- Local saved selections are separated by account and server.
- Temporarily reveal hidden items without clearing selections.
- Restore individual channels/categories or all hidden items in a server.
- Searchable management lists and a settings-based fallback for selecting items.
- Does not change server permissions, channel follow settings or notification preferences.

## Settings and installation

Add or refresh the Valenced plugin repository:
`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

Or [download the beta19 ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.six-qol@0.1.0-beta19.zip) and install using Valenced's plugin manager.

Open Six's QoL settings, choose Strict Category Collapse or Custom Channel Hiding, and enable the features you want. Both default to off on a fresh install. Existing beta17–19 preferences are retained as supported by the package.

For custom hiding, use Custom Channel Hiding → Manage hidden servers → server → Hidden categories or Hidden channels. To restore everything for one server, use its restore action. If a cached channel list does not update, switch servers or restart Discord.

## Beta19 changes and known limitations

- Fixed unexpected settings navigation resets caused by ordinary user-state changes.
- Fixed hidden category headers remaining visible after their children were hidden.
- Both fixes were confirmed working by the device tester. Strict collapse and custom hiding are the current development baseline.
- A short additional startup delay was observed; its cause has not been verified.
- Incoming mention behavior in collapsed categories remains to be verified on-device.
- This is a development beta, not a final stable release. Disable the affected feature if a client update causes incompatibility.

MIT License. Author: ItsTripleSix.
