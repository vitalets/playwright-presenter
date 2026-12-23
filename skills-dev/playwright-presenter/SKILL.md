---

name: playwright-presenter
description: Records a video presentation of a web app feature or user flow with the Playwright CLI, in the real browser, with a hand pointer, drag-selection highlights with captions and click ripples that show what happens and prove it works. Use when asked to record, demo, present or verify a feature on video, to reproduce a reported bug, or to highlight, point at or caption elements in a Playwright recording.
---

# Playwright presenter

Record one short video of the main test case for someone new to the app. Show the real behavior and verify
what the video claims. Leave additional cases for another request.

Use the app's UI or API for necessary setup and interactions, then restore its data. Change code,
configuration, storage or responses (including mocks) only with explicit authorization for this scenario.
Fix recording scripts and record genuine application failures.

Keep credentials, tokens and private browser details out of output, recordings and shared files.
`<skill-dir>` is the directory containing this file.

## Asking the user

When you need a file, sign-in help or installation approval, ask and wait. If no question tool is available,
`CI` is set or the caller forbids questions, stop and report what's missing and how to provide it.

## Inputs

Explicit inputs win. Infer the rest.

| Input                 | Default and choices                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| What to show          | The user's request                                                                                                          |
| App URL               | Infer from the running app, Playwright config or project scripts                                                            |
| Auth                  | Storage state, test credentials, preloaded session or user's signed-in browser when needed                                  |
| Output directory      | `recordings/<YYYY-MM-DD>/recording-<N>/` under the working directory, today and first unused number from 1. Always a folder |
| Viewport              | Desktop by default. Accept mobile, tablet, desktop, width, height, ratio or exact dimensions                                |
| Orientation           | Horizontal by default for desktop and tablet, vertical for mobile                                                           |
| Visibility            | Headless throughout unless visible browser or high density requested                                                        |
| High density          | Off. HiDPI, Retina or 2× requires headed recording at twice the CSS dimensions                                              |
| Frame rate            | 25 fps                                                                                                                      |
| Format and size limit | MP4 or requested WebM, unlimited unless given a limit in MB                                                                 |
| Attempts              | 3 recordings including the first                                                                                            |
| Cursor size           | 40 px                                                                                                                       |
| Speed                 | 1× unless the user explicitly requests a different speed                                                                    |
| Files                 | Only files the caller supplies or identifies                                                                                |

Set cursor size once with `page.presenter.setOptions()` in `scenario.js` before its steps.
Omit `speed` entirely unless the user explicitly requests a playback speed. If requested, set it in the same call.
Keep the default pace even for transient UI or a request to keep the video short.
Never vary speed, `moveMs` or `fadeMs` mid-scenario. Report any step that cannot be shown at the required pace.

## 1. Collect context

Create the output directory for the plan, scripts and video. Note whether the default `recordings/`
and `.playwright-cli/` directories already exist. Never edit `.gitignore`.

Inside the project, read the relevant source, diff and tests before opening the browser. Trace shared code
to all affected pages and identify their URLs, labels and expected states. Outside the project, use the request.

**Before opening the browser**, run `node <skill-dir>/scripts/viewport.mjs start` with the
[caller's viewport preferences](references/viewport.md#starting-viewport). Use the returned CSS size for the plan and exploration.

When sign-in is needed, read [auth.md](references/auth.md). Use supplied auth first, otherwise use the project's
method or, outside the project, reuse the user's signed-in session as described there. Verify sign-in before recording.

Check that the URL responds. If needed, install project dependencies and start the app as documented.
Use its actual URL, allow a minute or two for readiness, diagnose startup errors and report unresolved failures.
On every exit before reporting, stop only servers you started, including their child processes.

## 2. Plan

Choose the fewest steps that prove the result. When the scenario allows, order steps to minimize scrolling
and avoid backtracking. Show nearby targets together and follow the natural reading order of the page.

Show shared changes on multiple contrasting pages and exercise changed behavior.
Normally stay within three pages and about one minute unless asked for more.
Track every affected page as shown or follow-up. Reserve follow-ups for the report.

Give each step a goal. A step passes when the app reaches that goal. For bug reproduction, title the plan
after the bug and expect the reported error or wrong state. Reproducing it counts as success.

Before choosing highlights and captions, read [visuals.md](references/visuals.md). Introduce each page and caption
every highlight.
Verify evidence before highlighting it. Choose what to highlight based on what best proves the requested result.
Open only the first URL directly, then use
the app's links and menus except when [returning in a new tab](references/multi-tab.md).

If an upload needs a file the caller hasn't identified, ask now. If unavailable, stop before exploring and
report “Not recorded: needs a file to upload”, where it's needed and accepted types. Apply the same rule
to uploads discovered later. Use filenames alone in captions, the plan and the report.

Write `plan.md` before exploration in plain language following [plan.example.md](references/plan.example.md).
Use the test case as title and omit locators, code and secrets.

- **Setup** lists the start command if needed, a separate “Open `<URL>`” item (exact for fixed URLs,
  `<port>` placeholder for a variable local port), browser size, user, scenario starting data and upload names.
- **Steps** is one numbered list from opening the first page through navigation, actions, highlights,
  expected text and values, and captions. Leave steps unmarked until recording ends.
- **Cleanup** describes what to undo or says “Nothing to clean up.”

## 3. Explore and rehearse

### Prepare the browser

Run CLI commands serially. Wait for each command to finish and check its exit status before issuing another.
If the shell returns a running session, keep waiting on that session. Never repeat a command just because
its output is empty or incomplete.

Prefer `playwright-cli` on PATH. If absent or helper installation fails the
`page.screencast.showOverlay` check, use project-local `npx --no-install playwright cli` after verifying
Playwright 1.59+ and CLI availability with `--help`. If neither works, ask before running
`npm install -g @playwright/cli@latest`. Stop and report if declined.

Use `open` (`--headed` for visible mode), `resize` to the starting CSS viewport, `state-load` when using saved auth, then `goto` the first page.
For HiDPI follow [high density](references/viewport.md#high-density) on every open. Wait for the expected
content before `snapshot` and resolve sign-in redirects first.

### Restore data after each run

**Before any changes**, identify the original application data. If setup, exploration or the scenario changes data, write
`cleanup.js` to undo exactly those changes through the app's API or UI. Leave existing records and storage
files intact. Make it repeatable from a fresh session using created IDs or other distinguishing data.
Write setup and cleanup as single `run-code` function expressions building URLs from `page.url()`.

Run cleanup after exploration, between rehearsals and after every recording attempt, including failures.
Inspect the page first, then clean up before `close`. Verify through the app that the original data is
restored. Closing the browser alone cannot confirm this. For a blocked CLI modal, close first and clean up
in a fresh session. Never clean up inside the scenario or while recording. Skip `cleanup.js` when nothing
changed. Report anything left changed and why.

### Build the scenario without recording

Add missing data through the app in one `run-code` call and save it as `setup.js` if needed.
Before each rehearsal and recording attempt, use setup as needed to recreate the scenario starting state.
After navigation and setup, install the helpers on the first page with
`playwright-cli run-code --filename <skill-dir>/scripts/presenter-lib.js`. They survive navigation.

- Before writing or running the first presenter action, read [presenter-lib.md](references/presenter-lib.md)
  for scenario format, checks, matching and options.
  Use `page.presenter` for supported visible actions and all captions.
  Call `highlightPageHeading` on the first page and after every navigation. Draw no other overlays.
- Before a file chooser or JS dialog trigger, read [dialogs.md](references/dialogs.md). Declare it on
  the presenter click even during exploration. Verify the exact count of uploaded results.
- Before opening a new tab, read [multi-tab.md](references/multi-tab.md) for navigation and recording files.

Explore with `snapshot` and plain Playwright in `run-code`. Execute each planned helper action and its check
immediately, including data changes. Count total and visible locator matches on the live page. Prefer stable
role, label and text locators over snapshot refs. Reveal hidden controls through visible interactions.
Target exactly one visible element for actions and exactly the proven visible set for highlights.

After opening or changing the page, use a read-only check that waits for the expected result and throws
on mismatch. Verify evidence before highlighting it. Save the verified steps in `scenario.js` using
`page.presenter.scenario()`. Keep environment values in the inputs and plan, outside the scenario.

Keep `plan.md` in sync as the flow changes. Preserve step goals. Correct expected text only when source
confirms a misreading.

When verifying a reported bug, check whether the reported behavior occurs. If it does, mark the
reproduction step ✅ and report that the bug reproduced. Highlight an expected error message in yellow.
If the bug appears as an incorrect state without an error message, highlight that state in red and still
mark the reproduction step ✅. If the reported behavior does not occur, mark the reproduction step ❌
and report what happened. See [the highlight rules](references/visuals.md#show-errors-and-reproduced-bugs).

When verifying a feature, if the app genuinely misses a goal after waiting, end the scenario there.
For the recording, verify the observed outcome and [highlight it in red](references/visuals.md#show-errors-and-reproduced-bugs)
before any check can throw and prevent the highlight. For an unexpectedly missing element, omit the
failing check and highlight its container if present. Even if the script demonstrates the failure
successfully, mark the original goal as failed in both the plan and the report.

### Choose and verify the recording viewport

If replay is unsafe or a genuine app failure prevents valid sizing, keep the starting viewport,
skip unsafe rehearsals and report the limitation. Otherwise restore the scenario starting state and use the
recording options. **Reinstall the presenter helpers immediately before every rehearsal**, including retries,
to clear previous measurements. [Run the complete scenario once](references/viewport.md#choose-the-size).
After a script failure, fix it, restore the original data and repeat the full rehearsal.

After every successful rehearsal, **inspect `page.presenter.getActions()` even at a fixed size**.
**Before planning scrolls, run `viewport.mjs recommend` whenever a dimension is free.** A preset alone
leaves both dimensions free. Only two explicit dimensions or one dimension plus a ratio fix the size.
Pipe `page.presenter.getActions()` directly to the helper with the caller's original preferences.

When safe, [verify the candidate](references/viewport.md#verify-the-candidate), including fixed sizes.
Check layout, clipping and intentional scrolling. Save the final CSS size in `plan.md` before planning scrolls.

## 4. Record

**Before recording, run [scroll.mjs](references/viewport.md#rehearse-consecutive-scrolls) on the complete
final-size rehearsal**, including at fixed sizes. An empty plan means no scrolls can be combined.
Apply its combined scrolls in `scenario.js` and rehearse
again. Verify that the combined actions stay still and the script returns an empty scroll plan. Preserve
intentional scrolling. Document any unsafe replay or infeasible combination in `plan.md`.

Before recording, confirm the flow and size in `plan.md`, rehearsal results or limitations, and cleanup.
If cleanup was incomplete, record the actual state and disclose it. Respect the attempt limit.

1. Close the rehearsal session. For each attempt open a fresh session following the scenario header,
   using the final viewport, auth, first URL, optional setup and helpers. Wait for the starting state.
   If `scenario.js` ran before recording, treat that as rehearsal, clean up and restart the session.
2. Run `playwright-cli video-start <output-dir>/video.webm --size <width>x<height>` using the viewport
   dimensions (double for HiDPI). Include `--fps <rate>` on every attempt when supplied.
   Record even if the feature is broken or the page failed to load.
3. Run `playwright-cli run-code --filename <scenario path>` exactly once per attempt, without pauses
   between steps. Wait for it to finish before stopping the video.
4. Run `playwright-cli video-stop` and verify the files exist. For HiDPI check the first recording's
   frame as directed in viewport.md. Inspect any failure with `snapshot` and `run-code` before cleanup.
5. Clean up and close the session.

- **Success** — keep the recording unless a HiDPI retry is needed.
- **Uncertain recording state** — discard the attempt and start a fresh session if a retry remains.
- **Script failure** — fix the script and repeat the complete rehearsal when safe before retrying.
- **New application failure** — prepare the failure presentation and make the next attempt the last.

If no retry remains after a failure, keep the last video and report the failure. Delete all videos from discarded
attempts, including recordings from additional tabs.

Update `plan.md` to match the final recording and actual setup and cleanup, including what was restored
and any remaining changes. Mark each step after its number using `1. ✅` for reached goals (including
expected bugs) and `2. ❌` with the actual outcome for failures. Leave unexecuted steps unmarked.

## 5. Post-process

Unless the caller handles trimming, run `node <skill-dir>/scripts/post-process.mjs <video path>` once
on the first video using FFmpeg on PATH. Add `--max-mb <limit>`, `--format webm` and `--no-fade-out`
when requested. The script joins tabs, shortens still stretches, fades out by default and converts the
video. Use its first printed path. Without system FFmpeg, skip processing and report untrimmed WebM
and the need for FFmpeg. Playwright's cached build lacks required filters and encoders.

## 6. Report

If stopped before recording, start with “Not recorded:” and explain why and what the caller must provide.
Omit video and scenario links. Otherwise report:

- First disclose any authorized code, config, data changes beyond setup or mocks. Omit if none.
- Name the test case, leading with whether a requested bug reproduced. Summarize steps and checks,
  omitting sign-in. State whether checks passed. For failures give expected and observed results and
  whether the app or script appears responsible or it's uncertain. Quote every application error message
  verbatim, including errors that confirm a reported bug.
- Give the attempt count and script fixes between attempts. Link the final video, `plan.md`,
  `scenario.js` and any HiDPI config. Report any density fallback.
- When applicable, describe cleanup and remaining changes, give follow-up requests for uncovered pages,
  and suggest ignoring newly created default `recordings/` or `.playwright-cli/` directories only when
  inside Git and not already ignored.
