# Changelog

## 0.1.2

**Logos and chip**

- Provider logos: the chip shows the provider's mark, monochrome in the text
  colour (themes and the amber fallback highlight still apply), for every
  provider with a payer label. Unknown providers and "Provider unknown" keep
  the routing icon. Logos from Lobe Icons (MIT); see `THIRD_PARTY_NOTICES.md`.
- New settings *Display → Provider logos* (on by default) and *Display → Chip*:
  Icon / Icon + name. Icon only applies where a logo names the provider; other
  providers keep their name.
- The chip sits on the status-bar line like its neighbours (it was a few
  pixels too high).
- The Claude Code subscription provider is labelled `Claude Code (sub)` (was
  `Claude (sub)`), matching Hermes' own name, "Claude Code (subscription)". Its
  provider ID is unchanged.
- The chip's tooltip names the provider by Hermes' full name instead of its
  technical ID; the ID shows on hover over the name in the popover.

**Remaining quota**

- The popover shows the subscription's 5-hour and weekly windows as two small
  bars with the percent left (amber at 15% or less). Hovering a bar shows when
  it resets ("Resets in 2 h 10 min", "Resets Sat 12:00") in the app's own
  tooltip after 100 ms.
- Read from the usage Hermes already caches, in the same `model.options` reply
  the plugin used before; re-read after each turn and every 3 minutes. Where
  Hermes withholds the chat's own reading (plugin providers such as Claude
  Code), the profile's reading stands in when the profile has a single account
  for that provider. With several accounts the bars are replaced by "Quota
  hidden · N accounts signed in". A last-known reading (after a failed or
  throttled refresh) shows dimmed. API keys show no bars: Hermes reports no
  balance for them.

**Notifications**

- Friendlier fallback popups: "Switched to ChatGPT (sub)" / "Claude Code (sub)
  reached its usage limit." / "Retry in ~5 min", with models and the raw error
  under Details. A fallback from a subscription onto an API key adds "Now
  billed per token".
- "Back on Claude Code (sub)": one success notice when the primary provider is
  confirmed again after a fallback; the tooltip shows "Fallback from … · retry
  in ~N min" meanwhile. A deliberate model pick ends the watch.
- A plain provider change reads "Now using X · Switched from Y."

**Popover**

- The route card shows the logo in its brand colours without a tinted frame
  and names the provider once, by Hermes' full name.
- Compact settings: choices without a track (only the selected option is
  filled), smaller switches, tighter rows, and group headings with a faint
  accent tint.

**Docs**

- New cover and README images (settings and quota, chip styles, fallback
  alerts, provider changes). The outdated tooltip screenshot is removed.

## 0.1.1

- Runs on Hermes 0.23.0 and newer (`requires_hermes: ">=0.23.0"`, was
  `>=1.0.3`); tested on 0.23.0 (macOS) and 1.0.3 (Linux).
- Fallback popups also format Hermes 0.23's wording
  (`… via <provider> unavailable (…)`) as a route, reason and retry hint
  instead of raw text.
- Fix: the chip no longer flashes `Provider unknown` and loses the turn's
  confirmed provider while an agent works. Desktop re-creates the focused
  owner object with the same content on every session-list refresh (about
  every 10 s); the plugin now resets only when the chat, owner or connection
  state really changes.

## 0.1.0

First public release.

- Status-bar chip: the provider serving the focused chat, from verified
  runtime events only; the selected route otherwise (muted).
- Payer labels with `(sub)` or `(API)` where the provider ID settles it
  (e.g. `Claude (sub)`, `ChatGPT (sub)`, `OpenRouter (API)`); no suffix for IDs
  that serve both.
- Fallback alerts: amber chip highlight (30 s / 1 min / 5 min), in-app popup
  (off / 5 s / until dismissed), optional system notification.
- A confirmed provider change gets one neutral info notice, never called a
  fallback.
- Providers outside the built-in payer map show Hermes' own catalog name for
  that exact slug, or `Unknown provider: <id>` when Hermes has none.
- Settings popover built from the app's own controls (switches, segmented
  choices), with a route card for the selected route.
