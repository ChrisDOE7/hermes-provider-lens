# Provider Lens

<p align="center"><img src="docs/cover.png" alt="Provider Lens" width="800"></p>

**Which provider is actually answering this chat?** Provider Lens adds one chip
to the Hermes Desktop status bar that names the provider serving the focused
chat, and tells you when Hermes falls back to another one.

<p align="center">
  <img src="docs/settings.png" alt="Provider Lens settings popover: selected route card and fallback alert settings" width="420">
</p>
<p align="center">
  <img src="docs/fallback-popup.png" alt="Fallback popup: [Claude (sub)] claude-opus-5-5 → [ChatGPT (sub)] gpt-5.5, usage limit reached, retry in ~300 s" width="720">
</p>

## What you see

| Chip | Meaning |
|---|---|
| `Claude Code (sub)` (normal colour) | Provider confirmed by the running agent in this chat. |
| `Claude Code (sub)` (muted) | The selected route. Nothing has confirmed it at runtime yet. |
| `Claude Code (sub)` (amber) | Hermes reported a fallback in this chat. Stays amber for the duration you set. |
| `Provider unknown` | No focused chat, gateway disconnected, ambiguous route, or the last confirmation expired. |

Hover the chip for details: the provider's full name in Hermes (e.g. "Claude
Code (subscription)"), whether the route is confirmed, and a queued change for
the next turn. Click it for the settings popover; hovering the provider name
there shows its technical ID.

<p align="center">
  <img src="docs/tooltip.png" alt="Hover tooltip: Selected route: Claude (sub) · claude-subscription-directsdk-experimental, Runtime not confirmed" width="560">
</p>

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

From the catalog (once listed):

```sh
hermes plugins install provider-lens
```

or straight from Git:

```sh
hermes plugins install ChrisDOE7/hermes-provider-lens
```

Then turn it on in **Capabilities → Plugins** (Desktop plugins install switched
off). Requires Hermes 0.23.0 or newer (tested on 0.23.0 and 1.0.3).

## How it decides

- **Confirmed provider**: only from the focused chat's own gateway, matched
  by connection, profile and session: a canonical `session.info` from the
  running agent, or provider-stamped `session.usage` for the current turn.
  Observations expire after 2 minutes. Two conflicting claims at the same
  revision show `Provider unknown` instead of picking one.
- **Quota**: the `usage.windows` Hermes attaches to the selected provider's
  row in `model.options` (account-wide windows only; never a pooled average).
- **Fallback**: only a `status.update` event of kind `fallback` for this chat.
  Its text is shown as Hermes reported it (route, short reason, retry hint)
  and is never parsed into the provider state.
- **Provider change**: two confirmed providers in a row that differ produce
  one neutral info notice (`Provider change confirmed: Nous → xAI`).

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
  usage Hermes already caches; re-read after each turn and every 3 minutes).
- **Writes:** its own settings to Desktop plugin storage.
- **Notifications:** in-app popups, and OS notifications only if you turn them on.
- **No** network calls, file access, shell commands, credentials, agent tools,
  hooks, middleware, background processes or telemetry.

## Development

```sh
npm test          # 36 behavioural tests: real plugin.js, mocked SDK, fake clock
npm run check     # syntax check
hermes plugins validate .
```

The tests run without a display or model calls. To try local changes, copy
`desktop/plugin.js` to `~/.hermes/desktop-plugins/provider-lens/plugin.js`.
Desktop hot-reloads it.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
Security problems: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Christopher De Oliveira Eberhard. Provider logos: Lobe Icons
(MIT), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
