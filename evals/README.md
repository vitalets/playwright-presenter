# Evals

By default, evals run over the dev version of the skill (`skills-dev`). To run over the released version, ask explicitly.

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

## Automated evals with skill-creator

An orchestrator agent runs the cases in `evals.json` as subagents, once with the dev skill (`new_skill`) and once with
the released one (`old_skill`), and compares the results. It uses Anthropic's
[skill-creator](https://github.com/anthropics/skills/tree/main/skills/skill-creator) for the benchmark and the viewer,
installed locally and gitignored at `evals/.agents/skills/skill-creator`. Checks are cheap and deterministic
(`check-run.mjs`): the files, the app unchanged, the scenario rules, the report, and the video's format and size only.

Ask the main agent:

```text
Run the evals from evals/evals.json with skill-creator's method, following evals/README.md "Automated evals".
```

The orchestrator, per iteration `N` and run dir `evals/workspace/iteration-N/eval-<id>-<name>/<config>/run-1`
(`<config>` is `new_skill` or `old_skill`):

1. `npm run bundle`, so the dev skill has a fresh `presenter.js`.
2. Runs the cases one by one, never in parallel: they share the browser and the app's port 5199. For each case and
   config: `node evals/prepare-run.mjs <skill-dir> <run-dir>` (prints the working dir; `skills-dev/playwright-presenter`
   for `new_skill`, `skills/playwright-presenter` for `old_skill`), then a subagent with this prompt:

   ```text
   Your working dir is <working dir>. Work only there; the playwright-presenter skill is in .agents/skills/ and the
   app in app/ (`npm run dev` starts it on port 5199). Do this task as the user asked, following the skill:
   <the case prompt>
   When done, stop the app and write your final report to <run-dir>/outputs/report.md.
   ```

3. Saves `total_tokens` and `duration_ms` from the subagent's completion to `<run-dir>/timing.json`, and writes
   `eval_metadata.json` in the eval dir.
4. `node evals/check-run.mjs <run-dir> <name>` writes `grading.json`.
5. `python3 -m scripts.aggregate_benchmark <workspace>/iteration-N --skill-name playwright-presenter` from the
   skill-creator dir, then reads `benchmark.md` and the failed expectations, and reports whether `new_skill` regressed
   against `old_skill`.

## Automated evals with promptfoo

The same three cases as a [promptfoo](https://www.promptfoo.dev) config in `evals/promptfoo/`: each case runs on the dev
skill (`new_skill`) and the released one (`old_skill`) through the headless Copilot CLI (`providers/copilot-cli.mjs`;
promptfoo has no built-in Copilot provider yet). Every run gets its own temp dir and its own `COPILOT_HOME`, so it
doesn't show up in your Copilot sessions, and the dir is kept for inspection (`$TMPDIR/pp-evals-pf-*`). The checks are
the shared ones in `evals/checks.mjs`.

```bash
cd evals/promptfoo
npm install
npm run bundle --prefix ../..   # the dev skill needs a fresh presenter.js
export PROMPTFOO_CONFIG_DIR=$PWD/.promptfoo PROMPTFOO_DISABLE_TELEMETRY=1
npx promptfoo eval --no-cache --no-share                       # all cases, both skills (about 12 minutes)
npx promptfoo eval --no-cache --no-share --filter-pattern add-todo --filter-providers new_skill
npx promptfoo view
```

It uses your `gh auth token` unless `COPILOT_GITHUB_TOKEN` is set. Cases run one by one (shared browser and port 5199).

The default promptfoo way to isolate runs, `copy_working_dir`, is in `promptfooconfig.default.yaml` (with the simpler
`providers/copilot-simple.mjs`): run `node prepare-fixtures.mjs` first and set `COPILOT_GITHUB_TOKEN=$(gh auth token)`.
