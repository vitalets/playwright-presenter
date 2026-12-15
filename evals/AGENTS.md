# Agent notes

The evals run the skill (by default the dev one, `skills-dev/playwright-presenter`) with
[promptfoo](https://www.promptfoo.dev), using Copilot or Codex, and check the result with assertions. The config
is `promptfooconfig.yaml` in the repo root.

## Running

Each eval is a slow, paid agent run, so run one only when the change really needs it (e.g. an edit to the skill or the
presenter that the eval can show). Run a single eval yourself, selected by its description:

```bash
npm run evals:run -- --filter-pattern 'verify-feature \(success\)'
```

The pattern is a regex matched against `description`, so escape regex characters such as `(`, `)`, `.` and `*`, and quote
it for the shell. A pattern that matches nothing runs zero tests and still reports success.

`npm run evals:run:prod` runs the same evals on the released skill (`skills/`) instead of the dev one; it takes the
same options.

The `codex-luna` label selects GPT-6 Luna. Set `PROMPTFOO_PROVIDER_ID=copilot` for GitHub
Copilot, or set `PROMPTFOO_PROVIDER_ID=codex-terra` for GPT-6.1 Terra. The npm script passes this
variable to Promptfoo's `--providers` flag. Add other models to the providers list in `promptfooconfig.yaml` before
selecting them by ID.
Export the variable in your shell profile to set it for your OS account. Codex can reuse an existing CLI sign-in when
neither `OPENAI_API_KEY` nor `CODEX_API_KEY` is set.

Run `npm run evals:run:all` to select all configured providers. It accepts the same case filters.

Ask the user to approve before running more than one eval, which includes the full set (`npm run evals:run` without a
filter) and `--repeat`. `npm run evals` opens the results in the browser. The Copilot CLI authenticates with
`COPILOT_GITHUB_TOKEN`, or else with `gh auth token`.

## Running an eval with a custom prompt

Set `OVERWRITE_EVAL_PROMPT` to run a case with a custom prompt. It replaces the prompt of every case that runs, so
filter down to one case. The case still sets up the workspace and applies its `patch` and `env`, and its checks still
run: failures are expected when the prompt asks for something different. The results go to `evals/results/` as usual:

```bash
OVERWRITE_EVAL_PROMPT='/playwright-presenter …' npm run evals:run -- --filter-pattern 'verify-feature \(success\)'
```

## Layout

- `cases/*.yaml`: one scenario per file, as a list of cases (e.g. success and fail) with their prompts and own checks.
  `description` is the name `--filter-pattern` matches.
- `default-test.yaml`: checks every case must pass.
- `helpers/assertions/`: the checks, each configured by its `config` in the YAML and documented at the top of its file.
- `workspaces/`: each folder is a workspace, usually an app, copied for every eval run. A case picks one with
  `vars.workspace`.

## Isolation

- Promptfoo runs one case at a time so an agent's app discovery can't pick up a concurrently running case's server.
- `lib/workspace.ts` copies the workspace for each case (including uncommitted changes and `node_modules`), applies
  case patches, and snapshots the patched files for the diff assertion. Its `afterEach` hook removes the copy after
  saving artifacts.
- `helpers/copy-skill.ts` rebuilds the bundle and copies the skill under test into every workspace's `.agents/`
  (gitignored) before the run, and removes it afterwards.
- Each copy gets its own `PLAYWRIGHT_CLI_SESSION` through the provider's process environment. The Copilot provider also
  uses a private `COPILOT_HOME`. The app's Vite server takes a free port when the default one is busy.
- The apps keep their data (`db.json`) and request log (`requests.log`) in `APP_STORAGE_DIR`, a `storage/` folder next
  to the workspace copy rather than in it, so the agent can't reset or remove them. Cases check them in the `files`
  assertion with paths like `<storage>/db.json`.

## Results

After assertions, `lib/workspace.ts` copies the recording's `plan.md`, `scenario.js`, `setup.js`, `cleanup.js`,
`video.mp4` and the app's `storage/` folder to `evals/results/run-<N>/<case description>/` (gitignored), a new
`N` per eval run. Never delete old results: the user clears them by hand.

## Writing cases

Keep prompts concise. Use short bullets for setup, recording steps, and checks when a prompt has several instructions.
Include only details the agent needs to run the scenario.

Write a single string in `contains` or `notContains` inline, e.g. `notContains: [❌]`, and two or more as a block list,
one per line. Biome formats the YAML but doesn't change between the two.

## Editing this file

The evals are still experimental. Keep this file to major milestones: how to run them, the layout and the isolation.
Don't add every small decision (a new var, a test mode, an assertion's config); document those in the code they
belong to.
