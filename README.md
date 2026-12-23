# Provider Lens

<p align="center"><img src="docs/cover.jpg" alt="Provider Lens: a Hermes Desktop plugin that shows which provider answers your chat and when Hermes falls back" width="800"></p>

**Which provider is actually answering this chat?** Provider Lens adds one chip
to the Hermes Desktop status bar that names the provider serving the focused
chat, and tells you when Hermes falls back to another one.

<p align="center">
  <img src="docs/settings.png" alt="Settings popover: Claude Code (subscription) with 5h 17% and Week 81% remaining, display and fallback alert settings" width="720">
</p>

## What you see

| Chip | Meaning |
|---|---|
| `Claude Code (sub)` (normal colour) | Provider confirmed by the running agent in this chat. |
| `Claude Code (sub)` (muted) | The selected route. Nothing has confirmed it at runtime yet. |
| `Claude Code (sub)` (amber) | Hermes reported a fallback in this chat. Stays amber for the duration you set. |
| `Provider unknown` | No focused chat, gateway disconnected, ambiguous route, or the last confirmation expired. |

The chip shows the provider's logo and name, or just the logo (*Display →
Chip* in the settings):

<p align="center">
  <img src="docs/chip-styles.jpg" alt="Status bar chip in both styles: the Nous logo alone, and the Nous logo with the name Nous" width="720">
</p>

Hover the chip for details: the provider's full name in Hermes (e.g. "Claude
Code (subscription)"), whether the route is confirmed, a running fallback with
its retry time, and a queued change for the next turn. Click it for the
settings popover; hovering the provider name there shows its technical ID.

The label names the **payer**, not the model vendor, and says how it is paid
when the provider ID settles it:

| Suffix | Provider IDs |
|---|---|
| `(sub)` subscription login | `claude-subscription-directsdk-experimental` (Claude Code), `openai-codex` (ChatGPT), `xai-oauth` (xAI, SuperGrok / Premium+), `alibaba-coding-plan` (Qwen), `copilot` |
| `(API)` API key | `openai-api` (OpenAI), `xai`, `openrouter`, `deepseek`, `alibaba` (Qwen), `minimax`, `minimax-cn` |
| none | IDs that serve both kinds of login: `nous`, `zai`, `kimi-coding`, `qwen-oauth`, `minimax-oauth`, `gemini` |

A plain `anthropic` provider shows `Claude (auth unknown)`, because API keys and
Claude OAuth tokens share that ID. Claude served through Nous shows `Nous`. Any
other provider shows Hermes' own catalog name for its exact ID (the name in the
model picker), or `Unknown provider: <id>` if Hermes has none. The provider is
never guessed from the model name.

Each provider with a label above also gets its logo in front of the name, drawn
monochrome in the chip's text colour (so it follows your theme and turns amber
with the fallback highlight). Unknown providers and `Provider unknown` keep the
generic routing icon. Logos come from [Lobe Icons](https://github.com/lobehub/lobe-icons)
(MIT) and are trademarks of their owners; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Notifications

When Hermes falls back, a popup says where it switched, why in plain words,
and when the primary is retried; the models and the raw error sit under
*Details*. A fallback from a subscription onto an API key adds **Now billed per
token**.

<p align="center">
  <img src="docs/fallback-alerts.png" alt="Fallback popups: Switched to ChatGPT (sub), Claude Code (sub) reached its usage limit, retry in ~5 min; Switched to OpenRouter (API), now billed per token, retry in ~30 min" width="720">
</p>

A plain provider change gets a neutral notice, and once the primary is
confirmed again after a fallback, one **Back on …** notice closes it.

<p align="center">
  <img src="docs/provider-changes.jpg" alt="Notices: Now using ChatGPT (sub), switched from Claude Code (sub); Back on Claude Code (sub), the fallback to ChatGPT (sub) is over" width="720">
</p>

## Settings

Click the chip:

- **Selected route**: the provider picked for this chat, by Hermes' full name.
  For subscriptions, **Remaining** shows the 5-hour and weekly windows as two
  small bars (percent left; when it resets on hover), from Hermes' own usage cache.
  API keys show no bars: Hermes reports no balance for them. Where Hermes
  cannot attribute the chat's own reading (plugin providers such as Claude
  Code), the profile's reading is used if the profile has one account for that
  provider; with several, the card says so instead of guessing.
- **Next turn →**: a pick that takes effect from the next turn.
- **Display**
  - *Provider logos* (on by default; off shows the routing icon for every provider)
  - *Chip*: Icon / Icon + name (default). Icon only applies where a logo names the provider; other providers keep their name. The name is always in the tooltip.
- **When a fallback happens**
  - *Highlight chip* (on by default) and *Highlight for* 30 s / 1 min / 5 min
  - *Popup* (in-app): Off / 5 s / Until dismissed (default)
  - *System notification* (off by default; only while Hermes is in the background)

Settings are saved in the plugin's own Desktop storage.

## Install

From the [Hermes plugin catalog](https://github.com/NousResearch/hermes-agent/tree/main/plugin-catalog):

```sh
hermes plugins install provider-lens
```

or straight from Git:

```sh
hermes plugins install ChrisDOE7/hermes-provider-lens
```

Then turn it on in **Capabilities → Plugins** (Desktop plugins install switched
off). Requires Hermes 0.23.0 or newer (tested on 0.23.0 and 1.0.8).

## How it decides

- **Confirmed provider**: only from the focused chat's own gateway, matched
  by connection, profile and session: a canonical `session.info` from the
  running agent, or provider-stamped `session.usage` for the current turn.
  Observations expire after 2 minutes. Two conflicting claims at the same
  revision show `Provider unknown` instead of picking one.
- **Quota**: the `usage.windows` (or last-known windows) Hermes attaches to the
  selected provider's row in `model.options`; account-wide windows only, never
  a pooled average. The chat's own reading first; where Hermes withholds it,
  the profile's reading if the profile has a single account for that provider.
- **Fallback**: only a `status.update` event of kind `fallback` for this chat.
  Its known wording is turned into the popup text (raw text under *Details*);
  it never feeds the provider state.
- **Provider change**: two confirmed providers in a row that differ produce
  one neutral notice (`Now using xAI (sub)`), or `Back on …` when the primary
  of a running fallback is confirmed again.

## Limitations

- Fallback notices can be suppressed (`display.suppress_warning_notifications`)
  or missed during a disconnect, so no alert does not prove no fallback.
- A deferred model pick does not report its provider, so the next turn shows
  `Selection changed` without a destination.
- Covers the focused main chat, not auxiliary calls or subagents.
- English UI only.

## Privacy and disclosure

Provider Lens is a Desktop-only plugin (`desktop/plugin.js`) and uses only the
Desktop plugin SDK.

- **Reads:** gateway events for the focused chat, plus two read-only gateway
  calls to that chat's own profile: `session.info` (runtime provider) and
  `model.options` (selected provider, catalog names and the subscription
  usage Hermes already caches; read with and without the chat, after each
  turn and every 3 minutes). Each `model.options` call can also make Hermes
  refresh your plan usage from your signed-in providers in the background.
- **Writes:** its own settings to Desktop plugin storage.
- **Notifications:** in-app popups, and OS notifications only if you turn them on.
- The plugin itself makes **no** network calls and has no file access, shell
  commands, credentials, agent tools, hooks, middleware, background processes
  or telemetry.

## Development

```sh
npm test          # behavioural tests: real plugin.js, mocked SDK, fake clock
npm run check     # syntax check
hermes plugins validate .
```

The tests run without a display or model calls. To try local changes, copy
`desktop/plugin.js` to `~/.hermes/desktop-plugins/provider-lens/plugin.js`.
Desktop hot-reloads it.

## Contributing

Ideas and improvements are welcome:

- **Questions and ideas:** [Discussions](https://github.com/ChrisDOE7/hermes-provider-lens/discussions)
- **Bugs and concrete feature requests:** [Issues](https://github.com/ChrisDOE7/hermes-provider-lens/issues/new/choose)
- **Code:** a pull request from your fork; see [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security problems:** privately, see [SECURITY.md](SECURITY.md)

## License

[MIT](LICENSE) © Christopher De Oliveira Eberhard. Provider logos: Lobe Icons
(MIT), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
