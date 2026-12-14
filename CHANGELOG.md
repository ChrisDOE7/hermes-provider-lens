# Changelog

## 0.1.0

First public release.

- Status-bar chip: the provider serving the focused chat, from verified
  runtime events only; the selected route otherwise (muted).
- Payer labels with `(sub)` or `(API)` where the provider ID settles it
  (e.g. `Claude (sub)`, `ChatGPT (sub)`, `OpenRouter (API)`); no suffix for IDs
  that serve both.
- Fallback alerts: amber chip highlight (30 s / 1 min / 5 min), in-app popup
  (off / 5 seconds / until dismissed), optional system notification.
- A confirmed provider change gets one neutral info notice, never called a
  fallback.
- Providers outside the built-in payer map show Hermes' own catalog name for
  that exact slug, or `Unknown provider: <id>` when Hermes has none.
- Settings popover built from the app's own controls (switches, segmented
  choices), with a route card for the selected route.
