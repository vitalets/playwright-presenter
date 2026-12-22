# Agent notes

The evals run the skill (by default the dev one, `skills-dev/playwright-presenter`) with
[promptfoo](https://www.promptfoo.dev), using Copilot, Codex or Claude Code, and check the result with assertions. The
config is `promptfooconfig.yaml` in the repo root.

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

`PROMPTFOO_PROVIDER_ID` picks the provider by its label in `promptfooconfig.yaml` (default `codex-luna`); the npm
script passes it to Promptfoo's `--providers` flag. The user may export it in their shell profile for their own runs.
When you run an eval, set it on the command to the provider of the agent you are, which overrides the profile:

- Claude Code: `claude-sonnet`. It uses the Claude Code sign-in, or `ANTHROPIC_API_KEY` when set.
- Codex: `codex-luna` (GPT-6 Luna) or `codex-terra` (GPT-6.1 Terra). Codex reuses the CLI sign-in when neither
  `OPENAI_API_KEY` nor `CODEX_API_KEY` is set.
- GitHub Copilot: `copilot`. It authenticates with `COPILOT_GITHUB_TOKEN`, or else with `gh auth token`.

```bash
PROMPTFOO_PROVIDER_ID=claude-sonnet npm run evals:run -- --filter-pattern 'verify-feature \(success\)'
```

Add other models to the providers list in `promptfooconfig.yaml` before selecting them by label.

Run `npm run evals:run:all` to select all configured providers. It accepts the same case filters.

Ask the user to approve before running more than one eval, which includes the full set (`npm run evals:run` without a
filter) and `--repeat`. `npm run evals` opens the results in the browser.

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
  and `.claude/` (gitignored) before the run, and removes it afterwards.
- Each copy gets its own `PLAYWRIGHT_CLI_SESSION` through the provider's process environment. The Copilot provider also
  uses a private `COPILOT_HOME`. The app's Vite server takes a free port when the default one is busy.
- Each case has a `debug/` directory beside the workspace copy. The scroll tracker writes `scrolls.json` there.
  The todo and auth servers recognize `presenter-eval-*/workspace` and log requests to `../debug/requests.log`.
  The todo app stores its database in `../debug/db.json` during evals and in its own directory otherwise.
  The workspace copy excludes that local database.

## Results

After assertions, `lib/workspace.ts` copies the recording's `plan.md`, `scenario.js`, `setup.js`, `cleanup.js`,
and `video.mp4` to `evals/results/run-<N>/<case description>/` (gitignored). It also copies the case's
`debug/` directory when it contains files. Each eval run gets a new `N`. Never delete old results.
The user clears them by hand.

## Writing cases

Keep prompts concise. Use short bullets for setup, recording steps, and checks when a prompt has several instructions.
Include only details the agent needs to run the scenario.

Write a single text check as a YAML string, e.g. `notContains: ❌`, and two or more as a block list, one per line.
The requests assertion uses `not-contains` for forbidden text.

## Editing this file

The evals are still experimental. Keep this file to major milestones: how to run them, the layout and the isolation.
Don't add every small decision (a new var, a test mode, an assertion's config); document those in the code they
belong to.
