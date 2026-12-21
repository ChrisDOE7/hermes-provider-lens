# Contributing

Thanks for helping. Bug reports, ideas and small, focused pull requests are
welcome.

## Where to go

| You have | Go to |
|---|---|
| A question, or you are unsure whether it is a bug | [Discussions → Q&A](https://github.com/ChrisDOE7/hermes-provider-lens/discussions/categories/q-a) |
| An idea you want to talk through | [Discussions → Ideas](https://github.com/ChrisDOE7/hermes-provider-lens/discussions/categories/ideas) |
| Something that shows wrong | [Bug report](https://github.com/ChrisDOE7/hermes-provider-lens/issues/new?template=bug_report.yml) |
| A concrete improvement | [Feature request](https://github.com/ChrisDOE7/hermes-provider-lens/issues/new?template=feature_request.yml) |
| A security problem | [Private report](https://github.com/ChrisDOE7/hermes-provider-lens/security/advisories/new), never a public issue |

For anything bigger than a small fix, open an issue or discussion first so we
can agree on the approach before you write code.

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

## How pull requests are handled

Fork the repository, push to a branch in your fork and open a pull request
against `main`. CI runs once the maintainer approves it for outside
contributors. Only the maintainer merges. A merged change reaches users only
in a release that is pinned in the Hermes plugin catalog, after another review
there.

## Trying a change locally

Copy `desktop/plugin.js` to `~/.hermes/desktop-plugins/provider-lens/plugin.js`.
Hermes Desktop hot-reloads it. Disable a catalog install of Provider Lens first,
or you will see two chips.
