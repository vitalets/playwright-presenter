# ADR 0001: The scenario is one run-code script, recorded whole in a fresh session

Status: accepted (2026-11-30)

## Context

The skill first explores the app to find locators, then records a video. The recording follows a scenario written
while exploring. It was a `scenario.jsonl`: one helper call per line, which the agent ran one `run-code` call at a
time while recording, so it could stop at a failed line, investigate and go on.

Problems found with it:

- Lines had no step text, start URL or setup, so the file couldn't be read or replayed on its own.
- The recorded code drifted from the explored code, and checks were hand-written throws without step context.
- The agent's thinking time between calls showed as stills in the video. A `run-code` call itself takes about
  1.2 s; the gaps were the agent.

## Decision

- **Scenario:** `scenario.js`, a single function expression for `run-code`, in the output dir. Each step is a
  `step(title, action, check)` call. `step` numbers the steps, prefixes errors with `Step N (title), action|check:`,
  and the script returns the steps that ran with what their helpers returned (e.g. `No heading found.`).
  (Changed from a `step` function written out in every `scenario.js`: it's now `page.presenter.scenario()`, so the
  agent can't get it wrong and the skill doesn't carry its code.)
- **Header comment:** one line naming, in order, the `playwright-cli` commands expected to run before the file
  (open, resize, state-load, goto, run-code for `setup.js` and for the helpers), without values: sizes, URLs and
  paths change between machines and come from the inputs and the plan. Not the video commands: the file may also
  run without recording. A data setup is saved as `setup.js` next to it. (Changed from a plain-words list of
  steps, which was long and mixed in recording.)
- **Explore:** run the whole flow on the live app without video, including steps that change data, each step with
  its check, then write `scenario.js`.
- **Record video:** each attempt starts a new browser session, starts the video and runs the whole file in one
  `run-code --filename` call. On failure the agent investigates the page as it was left, decides whether the script
  or the app is wrong, fixes `scenario.js` (or ends the scenario at the broken step), drops the video and starts the
  next attempt. Input **Attempts**, default 3, counts the first one.
- **State:** always a new session, even when a reload would reset the app. The agent undoes its run's data changes
  (while exploring, with `setup.js` and in the scenario) with `cleanup.js` in the output dir, through whatever the app
  offers (its API or UI), right before every `close`: so after exploring and after each attempt, never while the
  video records. It leaves all other data as it was, and reports what it couldn't undo.
  (Changed from never deleting or resetting data at all, which left the eval app and users' apps full of test data
  and made the agent restart the dev server to reset it.)
- **Output dir:** always a folder (never a video path) holding `plan.md`, `scenario.js`, the video, and `setup.js`
  and `cleanup.js` when the run adds data. `plan.md` is
  always written: a title, a `## Setup` bullet list, then a `## Steps` numbered list whose first step opens the
  first page. Only the final `scenario.js` is kept, no versions per attempt.

## Alternatives considered

- **Keep JSONL, one call per line:** resumable, but leaves pauses in the video and an unreadable file (above).
- **Resume a script from the failed step**, with progress kept on `page` or passed as `(page, { from: 5 })`: it
  worked in a prototype, but hides state in the page, and resuming needs the page exactly as the failed step left
  it, which a fixed step may not match. Running a slice of the file also loses variables declared in earlier steps
  (`ReferenceError`).
- **One file per step, or snippets joined before each run:** more files and glue for the agent, and the same resume
  problems.
- **Ignoring the stored start step through an env var on later runs:** not possible, `run-code` has no `process` or
  `require` (see [bundle.md](../bundle.md)).
- **Inline code instead of `--filename`:** works and costs the same tokens (both echo the code back), but hits
  Windows `cmd.exe`'s 8191-character limit and needs quoting.
- **A dry run that stops before side effects:** doesn't test the full flow. Exploring does everything; the fresh
  session and the cleanup handle the state.
- **Cleanup as the scenario's last steps:** it would show in the video, which should show only the feature.

## Consequences

- The video has no agent pauses between steps; `run-code` doesn't cut off a long run (90 s tested).
- A failed attempt costs a full rerun. Fine for short videos (up to about a minute).
- `console.log` in `run-code` is swallowed, so progress shows only through the returned steps or the labelled error.
- Errors carry no line numbers; the `step` label is what points to the failed step.
- Flows that can't be repeated from a fresh session, and whose data the app gives no way to delete, need the user to
  reset the app first.
