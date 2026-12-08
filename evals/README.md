# Evals

The automated evals (below) run the dev skill (`skills-dev`). The scenarios here are prompts for trying the skill by hand, in
an agent that has the skill installed.

## Scenario: Adding a todo item (success)

```text
/playwright-presenter make a video of adding a todo "Buy milk".
App path: evals/app
```

## Scenario: Adding a todo item (bug)

```text
/playwright-presenter reproduce a bug: adding todo item fails
App path: evals/app
Open the todo page with `?adding-fails` and keep that parameter on reload.
```

## Scenario: Select with scroll

```text
/playwright-presenter for evals/app:

The scenario: prepopulate the list with 20 todos, so the scroll appears, and highlight the entire list showing that all todos are visible.
```

## Scenario: Multiple tabs

The "About" link under the todo card opens `about.html` in a new tab, so the video has to follow the popup.

```text
/playwright-presenter in evals/app record a video checking the about page, opened from the main page.
```

## Scenario: Failed to reproduce

With `?empty-after-first`, server returns empty list of todos, from the second request.

```text
/playwright-presenter 
- start the fresh evals/app 
- prepopulate 3 todos via api
- for navigations always use query param `?empty-after-first` 
- record a video of adding todo.
```

## Automated evals with promptfoo

The same cases as a [promptfoo](https://www.promptfoo.dev) config, `promptfooconfig.yaml` in the repo root. Each runs the dev skill
(`skills-dev/playwright-presenter`) through the headless Copilot CLI and checks the result with assertions. The code is
in `helpers/`, in TypeScript that Node runs directly.

- **Isolation:** promptfoo's `copy_working_dir: copy` gives every call a fresh copy of `evals/app` (uncommitted changes
  included, `node_modules` too) and removes it after the checks.
- **Skill:** the `extensions` hook `helpers/copy-skill.ts` rebuilds the skill's bundle and copies it from `SKILL_SOURCE`
  to `SKILL_TARGET` (both set in the config's `env`) before the evals start, so every copy of the app has it, and removes
  it afterwards. The target is under `evals/app/.agents/`, which is gitignored.
- **Provider:** `helpers/copilot-provider.ts` runs `copilot -p` in the copy. The session lives in a private
  `COPILOT_HOME` next to the copy, so it never shows up in your Copilot sessions.
- **Assertions:** `helpers/assertions/`, each used in `promptfooconfig.yaml` with its own `config`: `files.ts` (a list of `files`,
  each with `path`, `exists`, `contains`, `notContains`, `ignoreCase`), `diff.ts` (`base`, `unchanged`, `changed`, `ignore`: what the agent
  changed compared with the app) and `video.ts` (`path`, `width`, `height`; format and size only). A `*` in
  a path stands for one segment, as in `recordings/*/*/scenario.js`. Checks that apply to every case are in
  `default-test.yaml`; each case is a file in `evals/cases/` with its prompt and its own checks.

```bash
npm install                                              # promptfoo and the Copilot CLI are root dev dependencies
npm run evals:run                                        # all cases (about 6 minutes)
npm run evals:run -- --filter-pattern add-todo           # one case, by its description
npm run evals                                            # open the results in the browser
```

The scripts use `evals/promptfoo.env` for promptfoo's settings (results in `evals/.promptfoo`, no telemetry). The Copilot
CLI authenticates with `COPILOT_GITHUB_TOKEN` or else with `gh auth token`.

Two cases run in parallel. Each has its own browser session (the provider sets `PLAYWRIGHT_CLI_SESSION`), and the app's
Vite server takes a free port when the default one is busy.
