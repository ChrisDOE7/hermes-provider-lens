# Contributing

Thanks for helping. Bug reports and small, focused pull requests are welcome.

## Before you open a pull request

```sh
npm test                    # behavioural tests: real plugin.js, mocked SDK, fake clock
npm run check               # syntax check
hermes plugins validate .   # the same check the Hermes plugin catalog runs
```

All three must pass. CI runs the first two on every push and pull request.

## Ground rules

- `desktop/plugin.js` stays one plain ESM file. Import only
  `@hermes/plugin-sdk`, `react` and `react/jsx-runtime`. No build step, no
  network calls, no file or credential access.
- Never infer a provider from a model name. Only a canonical runtime event
  may show a provider as confirmed. Anything unclear shows `Provider unknown`.
- A `(sub)` / `(API)` label suffix needs a provider ID that settles how it is
  paid. Point to the Hermes source that shows it.
- UI copy is English, short, and uses theme variables, never hardcoded colours.
- Add or update a test in `tests/` for every behaviour change, and note the
  change in `CHANGELOG.md`.

## Trying a change locally

Copy `desktop/plugin.js` to `~/.hermes/desktop-plugins/provider-lens/plugin.js`.
Hermes Desktop hot-reloads it. Disable a catalog install of Provider Lens first,
or you will see two chips.
