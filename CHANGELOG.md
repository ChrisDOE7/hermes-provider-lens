# Changelog

## 0.1.3

- New README images: cover, settings with quota, fallback alerts, provider
  changes and recovery. The outdated tooltip screenshot is removed.
- Quota for providers where Hermes cannot attribute the chat's own reading
  (e.g. Claude Code (subscription), a plugin provider): the profile's reading
  stands in when the profile has a single account for that provider. With
  several accounts the bars are replaced by "Quota hidden · N accounts
  signed in".
- A last-known reading (after a failed or throttled refresh) shows dimmed.
- Hovering a quota bar shows only when it resets ("Resets in 2 h 10 min",
  "Resets Sat 12:00") in the app's own tooltip after 100 ms, instead of the
  slow native browser tooltip.

## 0.1.2

- Remaining quota: the route card shows the subscription's 5-hour and weekly
  windows as two small bars with the percent left (amber at 15% or less; the
  reset time on hover). Read from Hermes' own usage cache in the same
  `model.options` reply the plugin already used, re-read after each turn and
  every 3 minutes. API keys and multi-account pools show no bars: Hermes
  reports no balance there.
- Friendlier popups: "Switched to ChatGPT (sub)" / "Claude Code (sub) reached
  its usage limit." / "Retry in ~5 min", with models and the raw error under
  Details. A fallback from a subscription onto an API key adds "Now billed per
  token".
- "Back on Claude Code (sub)": one success notice when the primary provider is
  confirmed again after a fallback (instead of a plain change notice); the
  tooltip shows "Fallback from … · retry in ~N min" meanwhile. A deliberate
  model pick ends the watch.
- A plain provider change reads "Now using X · Switched from Y."
- Provider logos: the chip and the route card show the provider's own mark
  (monochrome, in the text colour, so themes and the amber fallback highlight
  still apply) for every provider with a payer label. Unknown providers and
  "Provider unknown" keep the routing icon.
- The popover's route card shows the logo in its brand colours (marks that
  are black and white in the original use the text colour), with no tinted
  frame. The provider is named once (Hermes' full name); the chip label
  badge below it is gone.
- New setting *Display → Provider logos* (on by default).
- New setting *Display → Chip*: Icon / Icon + name. Icon only applies where a
  logo names the provider; other providers keep their name.
- The Claude Code subscription provider is labelled `Claude Code (sub)`
  (was `Claude (sub)`), matching Hermes' own name for it, "Claude Code
  (subscription)". Its provider ID is unchanged.
- Compact settings: choices without a track (only the selected option is
  filled), smaller switches, tighter rows, and group headings with a faint
  accent tint. The popover is about a fifth shorter.
- The chip's tooltip names the provider by Hermes' full name instead of its
  technical ID; the ID shows on hover over the name in the popover.
- Logos from Lobe Icons (MIT); see `THIRD_PARTY_NOTICES.md`.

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
