# AutoConvert

[Download 0.1.0-beta17](https://github.com/OnlyTripleSix/discord-addons/releases/download/plugins-2026.11.07/dev.itstriplesix.autoconvert@0.1.0-beta17.zip) · [Valenced repository](https://raw.githubusercontent.com/OnlyTripleSix/discord-addons/main/clients/valenced/index.json)

### AutoConvert 0.1.0-beta17 (Valenced beta)

A two-way chat conversion assistant for friends in different countries and time zones.

- **Friend allowlist:** automatic conversions apply only to explicitly saved friend profiles. Automatic outgoing sharing is limited to individual DMs with saved friends. Profiles use Discord user IDs, with regional preferences and time zones.
- **Regional units:** converts height, length, distance, weight, temperature, speed, volume, area, pressure, energy and fuel economy. Fractional inches preserve height precision. Duration conversion is available manually; ordinary elapsed time is not automatically converted by default.
- **Natural-language time:** understands supported clock expressions, today/tomorrow, weekday phrases, explicit dates, alternatives and ranges. Carries date context across multiple times, groups same-day ranges, and shows both dates for ranges crossing midnight. Ambiguous weekday phrases use a documented convention; review inferred results.
- **Multiple conversions:** processes supported mixed measurements, times and currencies in one message, with deduplicated results, separate lines and optional refresh of loaded message history.
- **Independent directions:** configure incoming local annotations/toasts, outgoing sharing, and your own private outgoing preview separately for each category. Choose inline or end-of-message placement and turn categories off individually.
- **Native Discord timestamps:** optional outgoing `Your Time:` timestamps and countdowns render in each viewer's local time zone. Outgoing sharing is off by default; local annotations do not modify sent messages.
- **Currency:** optional cached daily Frankfurter reference rates; only a public exchange-rate table is fetched, never messages, IDs or amounts. Rates are estimates, not live transaction quotes.
- **Manual tools:** conversion, time and unit panels, long-press Convert and Copy conversions, clipboard test and optional `/convert`, `/timestamp`, `/countdown`, `/shareconvert` commands with Coco's Command Lib 2.x.
- **Simple setup:** expandable sections, examples, regional defaults, custom unit preferences, fixed home zone or phone zone, 12/24-hour formatting and troubleshooting.

**Start here:** install the beta, open AutoConvert → My settings → Setup, choose your region/time zone, add a friend, and enable chat tools. Choose what you see from them and what you send to them. Disable the outgoing private preview if you only want the sent conversion.

**Compatibility:** built for Valenced 1.3.0. AutoConvert has no required Developer Mode or hidden API dependency; slash commands require the optional command library. This beta has been tested with local parser and regression checks, and earlier versions were exercised on Android. Not every native hook, client version or device configuration has been verified. Settings Pins 0.1.4 requires Developer Mode to discover new plugin IDs such as AutoConvert; this is a Settings Pins limitation, not a requirement to run AutoConvert.

## Examples

- Friend: `I'm 166.5 cm tall, it's 32 degrees outside` → fractional feet/inches and Fahrenheit when your friend uses Celsius and you use US units.
- Friend: `Tomorrow at 2pm, then home around 8pm or 9pm` → one converted event time plus grouped alternative return times, with the appropriate dates.
- You: `Let's play Saturday at 5pm` → optional native Discord timestamp labeled `Your Time:`.
- `11 hours` is an elapsed duration, not a time-zone conversion.

## Privacy and limitations

Message parsing runs on the device. Currency requests are opt-in. Local annotations are not sent; outgoing sharing deliberately modifies the message before it is sent and is restricted to saved friends' individual DMs. Previously sent messages are not edited. Natural-language parsing is rule-based and may miss ambiguous or unsupported expressions. Check important meeting times and exchange rates before relying on them.

Author: ItsTripleSix. MIT License.
