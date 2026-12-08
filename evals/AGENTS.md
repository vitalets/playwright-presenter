# Agent notes

The evals run the dev skill (`skills-dev/playwright-presenter`) with [promptfoo](https://www.promptfoo.dev), using the
headless Copilot CLI, and check the result with assertions. The config is `promptfooconfig.yaml` in the repo root.

## Running

Each eval is a slow, paid agent run, so run one only when the change really needs it (e.g. an edit to the skill or the
presenter that the eval can show). Run a single eval yourself, selected by its description:

```bash
npm run evals:run -- --filter-pattern add-todo
```

Ask the user to approve before running more than one eval, which includes the full set (`npm run evals:run` without a
filter) and `--repeat`. `npm run evals` opens the results in the browser. The Copilot CLI authenticates with
`COPILOT_GITHUB_TOKEN`, or else with `gh auth token`.

## Layout

- `cases/*.yaml`: one case per file, with its prompt and its own checks. `description` is the name `--filter-pattern`
  matches.
- `default-test.yaml`: checks every case must pass.
- `helpers/assertions/`: the checks, each configured by its `config` in the YAML. `files.ts` takes `files`, each with
  `path`, `exists`, `contains`, `notContains` and `ignoreCase`. `diff.ts` compares the run with the app: `base`,
  `unchanged`, `changed`, `ignore`. `video.ts` checks only the video's `path`, `width` and `height`. A `*` in a path
  matches one segment, as in `recordings/*/*/scenario.js`.
- `app/`: the todo app the agent records. Test modes are env vars the dev server reads at start: `ADDING_FAILS` makes
  adding a todo fail, and `EMPTY_AFTER_FIRST` returns an empty list from the second request on. A case sets them in
  `vars.env`, which the provider passes to the Copilot CLI, so the agent doesn't see them. The "About" link opens a new
  tab.

## Isolation

- Every call runs in a fresh copy of `app/` (uncommitted changes and `node_modules` included), which promptfoo removes
  after the checks.
- `helpers/copy-skill.ts` rebuilds the bundle and copies the dev skill into `app/.agents/` (gitignored) before the
  run, and removes it afterwards.
- `helpers/copilot-provider.ts` gives each call a private `COPILOT_HOME` and its own `PLAYWRIGHT_CLI_SESSION`, so runs
  share no Copilot session or browser. The app's Vite server takes a free port when the default one is busy, so cases
  run in parallel (`maxConcurrency` in the config).
