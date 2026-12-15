# Six's QoL

**Valenced for Android · v0.1.0-beta37 · Reliability overhaul · Development beta · by ItsTripleSix**

Discord, but with a little less bullshit. Three independent quality-of-life features, clean nested settings, and an optional Impulse Control Lock for when your own curiosity is the problem. Enable what you want and leave the rest alone. No Developer Mode required.

## 1. Strict Category Collapse

Ever collapse a category because you don't want to look at it, only for Discord to shove unread channels back in your face? What the fuck was the point of collapsing it?

- Keeps ordinary unread activity from forcing channels out of collapsed categories.
- Expand a category normally to see its channels and unread indicators.
- Protects the currently selected channel and channels with mentions, including known thread mentions, instead of blindly removing everything.
- Optional and independent of the other features.
- Recovers from temporary processing failures, reattaches after account/session changes, and repairs stale channel-list caches after unread activity or server navigation.
- Requests a scoped refresh on startup and server entry, with **Repair collapse now** as a manual fallback.
- Optional **Hide unselected voice previews** removes identified unselected Community-server voice activity previews in collapsed categories. It applies with Strict Category Collapse enabled; selected channels, mentions and identifiable active voice connections are protected.

**Collapse means collapse.** No need to mute the entire damn server just to clean up your channel list.

## 2. Custom Channel Hiding

Not every server is a Community server. Not every channel is worth following. And muting the entire server just to make a couple of annoying channels disappear is a ridiculous workaround.

- Long-press a channel and select **Hide Channel**.
- Long-press a category and select **Hide Category** to hide its header and everything inside it.
- Hide specific channels or entire categories independently of mute status and Discord's channel-follow settings.
- Selections are saved locally, per account and per server.
- Search for items to hide from the settings menu if you prefer.
- Temporarily reveal hidden items without deleting your preferences.
- Hide, restore and reveal changes request an immediate local refresh of the affected server. Includes a manual **Refresh current server** fallback. Recovery checks session readiness without continuously rebuilding the list or changing server settings.
- Automatically recovers from temporary failures and session replacement. Obsolete tracked rows are cleaned up to avoid exhausting tracking capacity.
- Restored selections are explicitly removed from saved storage, not merely from the current session.
- Restore individual channels, entire categories, or everything hidden in a server.
- Restoring a category doesn't automatically restore channels you individually hid inside it.

No changes to server permissions, notifications, or who can access a channel. This is a local visibility feature. Your channel list, your rules.

## 3. Advanced Block & Ignore

Ever block or ignore someone and Discord leaves that stupid little **"1 blocked message"** or **"1 ignored message"** box? You click it anyway because you can't help being curious, and suddenly you're reading the shit you blocked them to avoid.

Maybe you've already found one of the other great message-hiding plugins, but someone replies to a blocked message. Now you're seeing half a conversation, wondering what the hell the other person said, and the curiosity starts all over again.

This feature gives you four independent controls:

| Setting | What disappears |
| --- | --- |
| **Hide blocked** | Messages by blocked users, including their blocked-message placeholders. |
| **Hide replies to blocked** | Other people's direct replies to blocked users, when the original author can be identified. |
| **Hide ignored** | Messages by ignored users, including their ignored-message placeholders. |
| **Hide replies to ignored** | Other people's direct replies to ignored users, when the original author can be identified. |

No manual user lists. The plugin automatically uses the active Discord account's blocked and ignored relationships. Switch accounts and it uses that account's relationships and saved filter preferences. Hook attachment is retried after temporary failures or session replacement.

All four switches can be configured together. Select **Save changes**, then **Restart after saving** once, or force-close and reopen Discord. You do not need to restart after every single switch.

Want to hide messages but keep replies? Fine. Want to hide the entire mess? Turn on all four. The choice is yours.

### Impulse Control Lock — can't keep your fucking hands off it?

You blocked them for a reason. Yet here you are, hovering over the setting to turn the filter off because you just *have* to know what they're saying.

**Congratulations. Your own curiosity is now the final boss.**

Impulse Control is an optional, self-imposed lock. Configure your filters, save them, restart, and then enable the lock. All four filter controls are protected until you deliberately unlock them. On supported Valenced builds, the ordinary Six's QoL plugin card is removed from the plugin manager and replaced with a dedicated **Six's QoL (locked)** settings shortcut. So no easy little off-switch just because your brain decided it needs a fresh serving of drama.

You can still use Strict Category Collapse and Custom Channel Hiding normally. The lock doesn't hold the unrelated features hostage.

#### How to unlock

Three different, randomly generated challenges stand between you and your bad decisions. No fixed password. No memorized question bank. No simply closing the screen to reroll the tasks.

The challenge pool contains:

| Challenge | What you have to do |
| --- | --- |
| Arithmetic | Work out a moderately annoying multiplication-and-subtraction problem. |
| Memory | Memorize six characters shown for eight seconds, then reproduce them. |
| Reverse sequence | Type a nine-character string backward. |
| Number sorting | Sort eight distinct numbers from smallest to largest. |
| Pattern recognition | Work out the next number in a sequence with increasing gaps. |
| Transcription | Type a randomized 32-character string. |
| Symbol matching | Find every matching character in a shuffled grid. |
| Sequential tapping | Tap twelve numbers in order while their positions are shuffled. |

Fail arithmetic? The next attempt excludes arithmetic. The selection system also reduces the chance of types you've repeatedly failed. It's supposed to be inconvenient, not an IQ exam. There is no countdown forcing you to submit an answer; the memory task has a display timer, and you can view the same sequence again.

- Complete all three tasks, request the unlock, wait **30 seconds**, then confirm.
- Wrong answer? Wait **15 seconds** before the next attempt, which gets a fresh mix excluding the last failed type.
- Fail five attempts? You're eligible for the timed fallback after **60 seconds**. Request the unlock and wait the additional **30 seconds** before confirming.
- Even deliberately failing five attempts costs at least **2 minutes 30 seconds** of enforced waiting, plus the time you spend interacting.
- Leaving an unfinished challenge keeps the same challenge available to resume. Restarting Discord does not intentionally reset the saved lock, challenge progress, failure count or cooldowns.

The goal is to make reading that drama feel like more fucking work than it's worth. If you genuinely need to unlock, you can. It's a speed bump, not a prison sentence.

#### Impulse Control Statistics — your personal bullshit counter

Your account has a local scoreboard for the ongoing battle between curiosity and common sense:

- Times unlocked
- Challenge attempts started
- Attempts paused
- Failed attempts
- Timed fallback unlocks
- Current locked streak
- Longest locked streak
- Total time locked

Unlocks are counted regardless of the reason; the plugin doesn't pretend to know whether you had a good reason or just wanted to snoop. Stats are account-specific and stored locally. Unlock before resetting them.

### Installation and settings

Add or refresh this URL in Valenced's plugin repositories:

`https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json`

Or [download the beta37 ZIP](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/packages/dev.itstriplesix.six-qol@0.1.0-beta37.zip) and install it through Valenced's plugin manager.

1. Install or update Six's QoL and open its settings.
2. Enable whichever channel features you want.
3. Open **Advanced Block & Ignore**, choose the four filters, save, and restart once.
4. Check that your filters behave as intended.
5. Optionally enable **Impulse Control Lock** after the filters are active. At least one filter must be enabled.

On a fresh install the features and filters are off. The lock is opt-in. Existing compatible preferences and the plugin ID are retained. If coming from experimental beta20–24, reselect the four filters in this build; their experimental storage and lock state are not reused.

For hidden channel management: **Custom Channel Hiding → Manage hidden servers → server → Hidden categories / Hidden channels**. Use temporary reveal to inspect without clearing your saved rules.

When the ordinary plugin card is hidden by the lock, use the **Six's QoL (locked)** shortcut in Valenced settings. If that supported settings API is unavailable, the lock protects the four in-plugin controls but may not hide the manager card. The lock is not a security boundary: emergency Recovery Mode, uninstalling outside the normal guarded controls, or deliberately clearing app/plugin data can bypass it. Use it on your own account, not as an access restriction for someone else.

### Compatibility and limitations

- Beta27's original features and lock were tested on Android. Subsequent device testing identified intermittent collapse and voice-preview failures. Beta37 addresses those issues and additional reproduced defects, and passed 265 local regression assertions. Extended on-device verification of beta37 is still pending. This remains a development beta.
- Advanced Block & Ignore filters server message rows, not DMs. It does not change Discord relationships or delete messages on the server.
- Direct replies may briefly appear until Discord loads their referenced author or regenerates the chat rows. Unidentified references and uncertain/mixed placeholder groups are kept visible rather than risking removal of unrelated messages.
- Hide/unhide and temporary reveal now request a scoped local channel-list refresh. If the native cache shape or notification API is unsupported, use **Custom Channel Hiding → Refresh current server**, switch servers, or expand/collapse. A restart is a last resort.
- Live mention protection was designed into Strict Category Collapse; the dedicated incoming-mention edge case has not been separately verified.
- Strict collapse and custom hiding first attempt initialization after approximately 0.75 seconds; Advanced Block & Ignore first attempts after approximately 2 seconds. Readiness and retries determine when the features actually apply.
- When Custom Channel Hiding is disabled, a different server's already cached presentation may retain hidden rows until Discord rebuilds its list. Switch servers or reopen Discord if necessary.
- Voice suppression depends on recognized opt-in and voice state; unknown states are left alone rather than hiding selected or connected channels.
- Settings writes are serialized and checked, but are not guaranteed crash-proof.
- If using another blocked-message hiding plugin, disable overlapping filtering while testing Six's QoL to avoid conflicting hooks.
- The lock does not prevent emergency recovery, and must not be relied upon as tamper-proof security.

### Beta37: reliability overhaul — less broken shit

This is the preferred replacement for beta30. No more giving up permanently because Discord had three bad reads in a row.

- **Collapse and voice previews:** independent account/session recovery, startup and server-entry refresh, late unread and voice-activity repairs, stale-cache reconciliation, and bounded cleanup of obsolete tracked rows.
- **Custom hiding:** coordinated visibility hooks, automatic recovery, scoped refreshes, tracking cleanup and correct deletion of restored items from disk.
- **Advanced Block & Ignore:** retry failed ChatManager attachment and rebind on session replacement without changing the four independent filters.
- **Impulse Control:** correct-answer verification after previous challenge failures, improved guard recovery, and retained cooldowns and statistics.
- **Storage:** serialized, verified writes that preserve unrelated settings and explicitly remove stale nested hiding rules.
- **Testing:** 265 local assertions across lifecycle, late unread activity, voice caches, server entry, combined features, storage and lock challenges; extended device testing remains pending.
- **Known remaining issue:** cached hidden rows in other servers may persist temporarily after disabling custom hiding; they disappear on native list reconstruction.

### Earlier improvements (beta28–30)

- **Beta28:** strict collapse no longer permanently detaches its hook after three temporary processing failures. It checks live account and mention state, revalidates category structure and backs off before retrying unexpected errors.
- **Beta29:** earlier readiness-checked startup attempts for channel hiding and message filtering. Added a read-only voice preview diagnostic to Strict Category Collapse.
- **Beta30:** hide/unhide, restore and temporary reveal request a local list refresh only for the relevant server. Includes a manual refresh fallback and refresh counters under Test status.
- The voice-preview diagnostic reports counts and field shapes, not names or IDs. Beta31–37 add and refine targeted suppression for identified unselected Community voice rows.
- Beta30 retained beta27's filtering and lock behavior; beta37 adds reliability fixes.

### What's new since beta19

- Advanced Block & Ignore: four independent filters, automatic relationship detection, account-specific configuration, saved changes and a single restart.
- Integrated the independently device-tested message-row filtering method; added a bounded in-memory author lookup cache.
- Added Impulse Control with eight randomized challenge types, adaptive selection, persistent cooldowns, statistics and supported plugin-manager protection.
- Preserved the existing channel features and nested settings.
- Previous beta19, beta27 and beta30 packages remain available through the repository catalog for rollback.

MIT License. Author: ItsTripleSix.
