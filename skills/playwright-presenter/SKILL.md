---

name: playwright-presenter
description: Records a video presentation of a web app feature or user flow with the Playwright CLI, in the real browser, with a hand pointer, drag-selection highlights with captions and click ripples that show what happens and prove it works. Use when asked to record, demo, present or verify a feature on video, to reproduce a reported bug, or to highlight, point at or caption elements in a Playwright recording.
metadata:
  version: "2026-12-20"
---

# Playwright presenter

Records **one video** of the main test case for the given context: a short presentation that shows a feature to a
viewer who has never opened the app, and proves it works. It may visit several pages; for more videos, the user
asks again.

**The app is read-only unless the user says otherwise.** The video shows the app as it is: when a step fails
because the app is wrong, record the failure and report it. Don't edit the app's code, data or config, and don't
mock its responses or state (e.g. with `page.route`), to make the scenario pass; only `scenario.js`, `setup.js` and
`cleanup.js` are yours to fix. `setup.js` may add the data the plan needs through the app's own UI or API. Change or
mock something only when the user explicitly asks for it for the requested scenario, and list every such change in
the report (step 6, "Report").

`<skill-dir>` below is this skill's base directory, e.g. `.agents/skills/playwright-presenter` or
`.claude/skills/playwright-presenter`.

## Process

1. **Collect context**: resolve the inputs and read the app's source to learn where the change shows.
2. **Plan** the test case as a short tour and write it to `plan.md`.
3. **Explore** the plan on the live app, without recording, and write it down as `scenario.js`. When the plan needs
   data the app doesn't have, add it and save that code as `setup.js`; when the run changed data, write `cleanup.js`
   to undo it.
4. **Record** the scenario on video, using at most the number of attempts specified. Each attempt runs `setup.js`
   before the video starts and `cleanup.js` after it ends.
5. **Trim** the video and convert it.
6. **Report** to the caller.

Throughout, leave the app's data as you found it (see "Cleanup").

### Parts of a recording

- **Environment**: `playwright-cli` commands (`open`, `resize`, `state-load`, `goto`) set the browser, viewport
  size, auth and URL. Their values come from the inputs and may change from machine to machine, so no file holds them.
- **Setup** (`setup.js`, optional): adds the data the plan needs through the app's UI or API, before the video
  starts.
- **Scenario** (`scenario.js`): everything the video depends on, presenter options (`setOptions`) included, so
  rerunning the environment, setup and scenario gives the same video.
- **Cleanup** (`cleanup.js`, optional): undoes what the run changed.

## Inputs

The caller may pass any of these explicitly; infer the rest. Explicit inputs always win.

- **What to show.** Default: the user's request.
- **App URL.** Default: inferred from the project: a running dev server, the Playwright config's `baseURL` or
  `webServer`, the dev script in `package.json`. When nothing responds there, start the app (see "Make sure the app
  is running").
- **Auth.** Given as a storage state file (load it with `state-load`), test user credentials, as _preloaded_ (the
  browser already starts signed in), or as the user's signed-in browser (see "Reuse the user's signed-in browser" in
  [auth.md](references/auth.md)). Default: if the app needs sign-in, see [auth.md](references/auth.md); when it has
  no sign-in, just open it.
- **Output dir.** A folder, never a file path. Default: `recordings/<YYYY-MM-DD>/recording-<N>/` in the current
  working directory, with today's date and `<N>` the lowest number from 1 that no folder there uses yet.
- **Viewport.** `mobile`, `tablet`, `desktop`, a width (e.g. `width 420`), a height (e.g. `height 900`), an aspect
  ratio (e.g. `16:9`, `9:16`), or exact width×height (e.g. `390×844`). Given dimensions and ratios are kept exact;
  see "Viewport" in step 3 ("Explore") for the rest. Default: desktop.
- **Frame rate.** In frames per second, e.g. `fps 30`, passed as `--fps 30` in step 4 ("Record video"). Default:
  25 fps, the Playwright CLI default.
- **High density.** When the user asks for it (high density, HiDPI, 2×, retina), record at twice the viewport
  dimensions, sharp on HiDPI screens (see "High density"). Default: off.
- **Size limit.** In MB, passed to the trim script (step 5, "Trim the video and convert it"). Default: none.
- **Video format.** `mp4` or `webm`, passed to the trim script (step 5, "Trim the video and convert it"). Default:
  MP4, which plays nearly everywhere (e.g. Jira previews it, not WebM).
- **Attempts.** How many times step 4 ("Record video") may record the scenario, the first time included. Default: 3.
- **Cursor size.** In px; `scenario.js` sets it before its steps:
  `async (page) => { page.presenter.setOptions({ cursorSize: 48 }); return page.presenter.scenario(…); }`.
  Default: 40, the presenter's default.
- **Speed.** A multiplier for the pace of the whole video, e.g. `speed 2` (twice as fast); `scenario.js` sets it once,
  before its steps, with `setOptions({ speed: 2 })`. Every step keeps that pace: never change `speed` or the
  durations (`moveMs`, `fadeMs`) mid-scenario. When the caller gave none and the app's timing needs it (e.g. a toast
  that disappears), you may pick another scenario-wide speed; when no speed fits, or the caller's doesn't, report
  that the step can't be shown. Default: 1.
- **Files.** Only the caller gives them, as absolute paths or where to take them (see "File uploads and dialogs").
  Default: none.

Never create or edit `.gitignore` yourself. When you use the default `recordings/` and it didn't exist before this
run, check whether it's inside a Git repository (`git rev-parse --show-toplevel`); if it is and Git doesn't
ignore it already (`git check-ignore -q recordings`), suggest in the report adding it to `.gitignore`.

Step 1 ("Collect context") creates the output dir. Put the plan (`plan.md`), the files of the recording's parts (see
"Parts of a recording") and the recorded video (`video.webm`) there. Step 5 ("Trim the video and convert it")
converts the video to the requested format.

### Browser visibility

Run exploration, rehearsals, and recording in a headless browser by default. Launch a visible browser with
`--headed` only when the caller requests a visible browser or high density.

### High density

Headless Chromium records at 1× only, so a high-density recording runs a visible (headed) browser at 2×. Before each
`open`, write `cli.config.json` to the output dir with the current viewport. Rewrite it when step 3 ("Explore")
adjusts the viewport:

```json
{ "browser": { "contextOptions": { "viewport": { "width": 1280, "height": 720 }, "deviceScaleFactor": 2 } } }
```

Then every `open` (exploring and each attempt) is `playwright-cli open --headed --config <output dir>/cli.config.json`,
and `video-start` gets `--size` at twice the viewport dimensions (e.g. `2560x1440` for 1280×720). Pass the
viewport's CSS dimensions to `resize`. The 2× frames come from the screen, so this needs a HiDPI (e.g. Retina)
display: on a 1× display the page fills only the top-left quarter of the video and the rest is gray. After the first
attempt, check a frame of the video (e.g. with `ffmpeg`); if the page fills only a quarter, record again without high
density and say so in the report. Mention the config file in the report, next to the other files.

## Asking the user

Some things only the user can give or allow: a file to upload, a way to sign in, installing the CLI. When the run
needs one:

- With a tool for asking the user (e.g. `ask_user`), unless the `CI` environment variable is set or the caller said
  not to ask: ask, and wait for the answer.
- Otherwise: don't wait for an answer that can't come. Stop, and report what's missing and how to provide it, so the
  caller can run again with it.

## 1. Collect context

Resolve the inputs (see "Inputs") and create the output dir.

**Inside or outside the app's project.** Usually the skill runs inside the app's project: you can read its source,
its diff when there is one, and its end-to-end tests (e.g. how they sign in). Outside it (e.g. an empty or temporary
folder a harness runs in), none of these exist: take everything from the user's request. When the app needs sign-in
and the request gives no auth, reuse the user's signed-in browser (see [auth.md](references/auth.md)).

When the app's source is available, read it before you open the browser:

- **Where users see it.** One page is rarely enough evidence: a change in shared code (a common component, hook,
  constant or layout) shows on every page built from it. Search for where the components, functions or constants
  are used and trace those uses to the pages that render them. Note their URLs and what they show.
- **What they see.** The exact text, labels, and states to expect.

### Make sure the app is running

Before opening the browser, check that the app's URL responds (e.g. `curl -sf -o /dev/null <url>`). If it doesn't,
start it yourself; don't ask the user to:

1. Check the project's README, docs, `package.json` scripts (`dev`, `start`, `preview`), `Makefile`,
   `docker-compose.yml`, or the equivalent for its language. Use the documented command and port to start the app.
2. If dependencies are missing (e.g. there is no `node_modules` directory), install them with the project's package manager.
3. Start it in the background and wait until the URL responds, up to a minute or two. If it fails, read its output
   and fix how you start it (e.g. the wrong port or command), or report it. The server may move to another port when
   the default one is busy: use the URL it prints.
4. Stop the app, with any processes it spawned, before you write the report, whether the recording passed or failed.
   Leave it running only when it was already running before you started.

## 2. Plan

Pick a **test case** that covers the main thing the context asks you to show and the result that proves it works.

Each step of the plan has a **goal**: the result it expects. When the context asks to reproduce a bug, the step that
triggers it expects the bug, not the correct behavior: an error message ("verify the bug report: adding todos doesn't
work" expects the error), or a wrong state ("added todos disappear after a reload" expects the list without them after
reloading). A step **passes** when the page reaches its goal, even when the goal is a bug, and **fails** when it
doesn't: the page shows something else, or the step can't be done (e.g. an error the plan didn't expect). Title a
bug's plan after the bug, e.g. "Bug: adding a todo fails".

Plan the video as a **short tour**: the fewest steps that prove the change works. Pick them by what each one
adds:

- **Spread.** When the change shows on several pages, show it on more than one, preferring the pages that differ
  most from each other.
- **Behavior.** When the change affects something users can change (e.g. paging, filtering, opening a dialog),
  do it and check the result again.

Stop when the next step would only repeat what the video already shows. The video is as long as its steps take,
e.g. 10 seconds for a changed label, up to a limit of 3 pages and about 1 minute, unless the user asks for a longer
flow.

**A file to upload.** When the test case needs a file to upload (e.g. attaching an image, importing a list) and the
caller gave none, get it now (see "Asking the user"). Without it, the video can't be recorded: stop before exploring
and report "Not recorded: needs a file to upload", saying where the upload is and which files the app accepts there
(e.g. `.png`, `.jpg`). Stop the same way when exploring finds an upload the plan missed.

On each page, **highlight what proves it**: the value that shows the result (e.g. a counter, a label, a total) and
the elements it applies to (e.g. the list items, the changed button). Move between pages **through the app's own
menus and links**, as a user would, so viewers see how they got there. Open a URL directly only for the first page.

For example, for the Active filter hiding done todos: open `/`, highlight the counter ("3 todos, 1 done"), then the
done todo ("Done already"); click "Active" and highlight the counter and the todos again; click "Completed" and
highlight the done todo there.

Write the plan down in your reasoning:

- A **coverage list**: every page where the change shows, marked _shown_ or _follow-up_. The follow-ups go into
  the report (step 6, "Report"), so the user can ask for them in another video.
- For the shown pages: their order and URLs, how to get from one to the next (menu and link names), and per page
  what to highlight, the text and values to expect, and the captions. No locators yet: you find them on the live
  pages while exploring.

At the end of planning, before exploring, write the plan to `plan.md` in the output dir. It's for a stakeholder
reviewing what the video will check, so keep it short and in plain words: the test case as the title, then a
`## Setup` section with a bullet list of what the test starts from (the app URL, the browser size, the user it signs
in as, the data it adds or relies on, the names of the files it uploads), then a `## Steps` section with one numbered
list for the whole video, then a `## Cleanup` section. See [plan.example.md](references/plan.example.md).

- **App URL:** always its own Setup item, "Open `<URL>`". Write the exact URL when it's fixed (the user gave it, or
  it's deployed). When you start the app yourself, put the start command in a separate item before it, and write the
  URL with a placeholder for the port, which can change between runs (`http://localhost:<port>`).
- **Steps:** the first step opens the first page; each later page is reached by a step that navigates there (menu and
  link names). Each step says what to do or highlight, what text and values to expect, and what caption to use.
- **Cleanup:** what it undoes, or "Nothing to clean up." when the run changes no data.

Leave out the coverage list: its follow-ups go into the report. No locators or code, and never credentials or tokens
(see [auth.md](references/auth.md)).

Keep the file in sync with the video: when exploring or recording changes the plan (see "Changing the plan" in
step 3, "Explore"), update it to match what the video shows. Leave the steps unmarked until recording
is done (step 4, "Record video", marks them).

## 3. Explore

Go through the plan once on the live app, without recording, to find working locators and check the flow, and
write it down as the scenario, a script that step 4 ("Record video") runs without searching.

**Changing the plan.** The live app may show that the plan guessed wrong about _how_ to show something. Change the
plan then: the navigation (a menu or link named differently), what to highlight (a better element for the same
point), the captions, or a step the page can't do as planned, replaced by one with the same goal. Fix an expected
text only when the source confirms the plan misread it (e.g. the source renders "3 items", not "3 todos"). A
step's **goal** stays as planned: when the page shows something other than the goal (a different value or state,
an error, a missing element), the step fails, and the scenario ends there (see below). Update `plan.md` right away
for every change.

### Running the CLI

The CLI keeps its files in a `.playwright-cli/` directory. Like `recordings/` (see "Inputs"), never add it to
`.gitignore` yourself: when it didn't exist before this run and is inside a Git repository that doesn't ignore it
already (`git check-ignore -q .playwright-cli`), suggest in the report adding `.playwright-cli/` to `.gitignore`.

The presenter requires Playwright's `page.screencast.showOverlay` API (introduced in Playwright 1.59) for the
pointer, highlights, captions, and click ripples. Try `playwright-cli` when it's on the PATH. For the project-local
fallback, check `npx --no-install playwright --version` for 1.59 or newer and confirm the bundled CLI is available
with `npx --no-install playwright cli --help`. The commands below use `playwright-cli`.

Loading `scripts/presenter-lib.js` before recording checks the overlay API on the actual browser session, including
when using the standalone CLI. If the standalone CLI fails this check, try the project-local
CLI. If neither CLI is usable, don't install anything on your own: ask the user to approve
installing it globally with `npm install -g @playwright/cli@latest` (see "Asking the user"), run that only after
they approve, and stop and report when they decline. Run its commands one at a time, never in parallel: they all
drive the same browser.
`playwright-cli --help` and `playwright-cli <command> --help` list the rest.

**Wait for the content each step needs.** Pages keep loading after `goto` and clicks return: lists, counters, menus
and other data appear seconds later, and until then the page may show an empty state (e.g. "No items found") or a
spinner. So every step waits for what it needs before you decide it's missing: wait for the content your plan
expects with a locator's `waitFor()`, then take the `snapshot`. Playwright actions and the presenter helpers wait for
their elements the same way (see "Matching" in [presenter-lib.md](references/presenter-lib.md)), up to the page's
default timeout (30 seconds). Keep that default. When one step takes longer (e.g. a report takes a minute to generate),
give the wait in that step's check its own `{ timeout }` so the result is present when the next helper runs. Wait for visible matches,
`.filter({ visible: true })`, rather than a bare `.first()`: the first match may be a hidden copy (see "Check every
locator" in step 3, "Explore"), and the wait then runs into its timeout.

### Presenter helpers

`<skill-dir>/scripts/presenter-lib.js` adds the helpers to the page as `page.presenter`.

```bash
playwright-cli run-code --filename <skill-dir>/scripts/presenter-lib.js
```

- Load it after `goto` and before `video-start`. It prints `Installed page.presenter: …`.
- Load it once, on the first page. It survives navigations and follows new tabs: a tab the app opens (a link with
  `target="_blank"`, `window.open`) gets its own pointer, and the helpers act there when given its locators (see
  "A page in a new tab"). Loading it twice is safe: the old pointers are removed.

Call the helpers with `playwright-cli run-code "async page => { … }"` (one line), e.g.
`await page.presenter.highlight(page.getByRole('listitem'), '3 todos, 1 done')`.

**Read [presenter-lib.md](references/presenter-lib.md) before writing the first step**: it documents every helper
(`highlightPageHeading`, `highlight`, `click`, `hover`, `fill`, `scenario`, `setOptions`), its options and its
errors. `page.presenter` is the `presenter` there. On top of it:

- Captions come only from the helpers: draw no overlays of your own.
- Pass the tab to `highlightPageHeading` when it's a new tab.
- When a helper finds only hidden matches, open the menu, tab or section that shows the element first, with a
  helper so the viewer sees it. When nothing matches, fix the locator. When an action's locator matches several elements,
  make it more specific (see "Check every locator" in step 3, "Explore").

### Rules for the video

Use the helpers for interactions they support. Don't use the CLI's `click`, `fill`, `hover` and `upload` commands
while recording: viewers wouldn't see the pointer.

Call `highlightPageHeading('<caption>')` right after the first page opens and after each navigation. The caption
names the page for a viewer who doesn't know the app: the heading plus "page" when it says that already (e.g.
"Todos page"), or a short description when the heading alone doesn't (e.g. "Todo details page" for a heading that
is just an ID). Choose whichever gives viewers more context.

The helpers scroll smoothly to off-screen elements, just far enough to show them. Show targets on the same
screen before moving down. When scrolling is part of the feature or must happen before the next target exists
(such as in an infinite feed), add an explicit scenario step that scrolls the page or feed container a bounded
distance. During exploration, find the distance needed and check for the expected new content after scrolling.
Once the target exists, let the helper bring it into view and highlight it.

- **Captions are short and say what the highlight proves**, in plain words for stakeholders, with the key value:
  e.g. "2 left to do" rather than "Todos: the counter shows 2 active items". No locators,
  code or technical terms.
- **Don't repeat the text inside the selection**: viewers can already read it. Say why this region matters at
  this step. A counter showing "2 active items" after a todo was checked off gets "One less after checking it off",
  not "2 active items"; a newly added todo "Buy milk" gets "New, not done yet", not "Buy milk". When the selection
  covers several items, give their count and state ("5 todos, 2 done"), not a list of their names.
- **Caption the actions that move the scenario forward when the caption tells viewers something the screen
  doesn't**: why this step, why this control, or what it changes. Judge each action by that, not by its type:
  - "Add to cart" on an Add to cart button repeats the label: leave it out, or say why ("Add a second pizza for the
    group order").
  - Typing a username and password in a sign-in form is self-explanatory: no caption.
  - Filling one field of a long form can be the point of the step: say why that field ("Delivery date decides the
    price").
  - "Keep only active todos" on an "Active" filter says what the click changes.
  - Skip a caption that the next highlight's caption already covers.
- **Highlight what the caption names, as viewers see it.** A check and a highlight may use different locators:
  the check proves the point with whatever is easiest to find and read (e.g. the title of each item in a list),
  while the highlight shows the things the caption talks about as a whole (for "2 left to do", the todos, not
  their titles). In the snapshot, find the element that holds each item (often a `listitem`, `row` or `article`,
  otherwise the parent that repeats once per item) and narrow it to the proven ones, e.g.
  `page.getByRole('listitem').filter({ has: <the check's locator> })`. Check while exploring that it matches as
  many elements as the check counted.
- **Nothing moves while something is highlighted**, so viewers can focus on it: highlight one thing at a time
  (e.g. first the counter, then the todos), and the smallest elements that prove the point (e.g. the counter,
  not the whole footer).
- **A caption never comes before its evidence.** Highlight only what a check has already confirmed (e.g. the
  counter after the check waited for `3 items`), so the video never shows a claim before the page
  supports it, e.g. while a list is still loading.
- **Highlight what's wrong in red** with `{ style: 'error' }`, when the page doesn't say so itself, and everything
  else in the default yellow:
  - A **failed step**: highlight what the page shows instead of its goal, an unexpected error message included,
    with a caption saying what's wrong, e.g. `2 items` instead of `3 items` gets "2 todos, expected 3". For a
    missing element, highlight the container it should be in, e.g. the empty list, with a caption saying what's
    missing ("New todo not added"). When the page has no such container, there's nothing to point at, so it gets
    no highlight.
  - A **passed step whose goal is a wrong state** the page shows without an error message, e.g. when reproducing
    a bug: highlight it the same way, e.g. the empty list gets "Still empty after adding".
  - A **passed step whose goal is an error message** stays yellow, since the message already says something
    failed: highlight it with a caption saying what it proves, e.g. "Adding fails".
- Leave out chapters (`video-chapter`, `page.screencast.showChapter`), `video-show-actions`,
  `video-start --cursor` and `locator.highlight()`: they cover the page, show technical action names, or draw a
  second pointer.
- Captions use the page's body font, then a system sans-serif. If they come out serif on a bare Linux machine,
  install `fonts-liberation`.

### Walk through the plan

1. Run `playwright-cli open` using the requested browser visibility (see "Browser visibility"), then
   `playwright-cli resize <width> <height>`, with the starting viewport from
   "Viewport" below. With a storage state file, run
   `playwright-cli state-load <file>` before the first `goto`.
2. Run `playwright-cli goto <URL of the first page>`, wait for its data and run `playwright-cli snapshot`. If it
   lands on a sign-in page, fix the auth first. When the plan needs data the app doesn't start with (e.g. 20
   todos to make the list scroll), add it now with one `run-code` call, the **setup**, and save its code as
   `setup.js` in the output dir. It builds URLs from `page.url()`, not a fixed origin, since the port may change.
   Then load the helpers (see "Presenter helpers").
3. Follow the plan step by step. Look around with `snapshot` and plain Playwright in
   `playwright-cli run-code "async page => { … }"`, then write each step of the video with the helpers and run it
   right away, with its check. Do every step, including the ones that change data: step 4 ("Record video") runs
   them again in a new browser session.
4. **Check every locator against the live page.** Count its total and visible matches. Pages
   often render hidden copies of an element (e.g. a mobile and a desktop layout), and a locator that also matches
   them makes the helpers wait for an invisible element.
   A locator for an action (click, hover, fill) must match exactly the one visible element to act on; a locator
   for a highlight must match exactly the visible elements that prove the point (e.g. the one counter, or all 3
   todos). Narrow a locator that matches more, e.g. with `.filter({ visible: true })`, a container, an exact name
   or `filter({ hasText })` on a row or list item. Prefer role, label and text locators over `aria-ref` refs, which
   change after a reload.
5. Write a **check** for each step that changes the page (opening it, clicking, or typing). Use plain Playwright
   to wait for the expected text, value, or element count and throw an error if the result is wrong.
   Playwright Test's `expect` isn't available in `run-code`, so wait with `waitFor()`, compare values yourself and
   throw an `Error` saying what was expected and found, e.g. `expected 3 todos, got 2`. A check only reads
   the page: no clicks, scrolling or navigation. Run each check right after its step and make sure it passes.
6. **Choose the recording viewport.** After exploring, follow "Choosing the size" in
   "Viewport" below with `playwright-cli run-code "async page =>
   page.presenter.getActions()"`, and rehearse the chosen size in point 9.

7. Write the **scenario** to `scenario.js` in the output dir: one function expression for `run-code` that passes
   every step to `page.presenter.scenario()` as a `step(title, action, check?)` call, in order. `action` is the
   helper call you ran in point 3, with your checked locators, and `check` the check from point 5, for the steps
   that change the page. The titles say what each step does in plain words, like the steps of the plan. For what
   the scenario returns and throws, see `scenario` in [presenter-lib.md](references/presenter-lib.md). Start the
   file with a two-line comment that names, in order, the
   `playwright-cli` commands expected to run before this file: `open`, `resize`, `state-load` when signing in,
   `goto`, `run-code (setup.js)` when there is a setup, and `run-code (presenter helpers)`. Only the command names,
   no values (sizes, URLs, file paths): they come from the inputs and the plan. Leave out the video commands (the
   file may run without recording) and how to run the file itself:

   ```js
   // Before the scenario, run the following playwright-cli commands:
   // open, resize, state-load, goto, run-code (presenter helpers).
   async (page) => page.presenter.scenario(async (step) => {
     const counter = page.getByRole('status').filter({ visible: true });

     await step(
       'Show the Todos page',
       () => page.presenter.highlightPageHeading('Todos page'),
       () => counter.getByText('3 items').waitFor(),
     );
     await step('Highlight the counter', () => page.presenter.highlight(counter, '3 todos, 1 done'));
   })
   ```

   Code outside the steps runs before the first one, so keep it to locators, which do nothing until used, and
   `setOptions`. End the file at the closing `)`, with no `;` after it: `run-code` rejects that.
8. When the run changed data, write `cleanup.js` and run it (see "Cleanup"), and check that the app shows the data
   the setup expects again.
9. **Verify any viewport adjustment before recording.**
   - **Replay each candidate** from the recording's initial state with its cursor size. Check its new entries in
     `getActions()` and restore state between rehearsals using setup and cleanup as needed.
   - **Accept a candidate** if it removes incidental scrolling or cursor clipping (or, for a lower inferred height,
     adds none), preserves the intended layout and scrolling, and passes the checks. Check that the adjusted
     layout introduces neither clipping nor incidental scrolling.
   - **Save the final size** in `plan.md` and use it for `resize`, `video-start`, and the high-density config.
     Keep the initial size if no candidate qualifies or the scenario can't safely be replayed.

### When a step fails

When a step fails (the page doesn't reach its goal after waiting: an expected element is missing, a value is
wrong, or an unexpected error shows), end the scenario at that step. The last step highlights in red what the page
shows instead (a wrong value, an error) or, for a missing element, the container it should be in (see "Highlight
what's wrong in red"). For a missing element, leave out the failing check: the video ends on the page without it,
and the report says what's missing.

### Viewport

Start at the desktop preset (1280×720) unless the caller gives a viewport. Keep every dimension and aspect ratio the
caller gives exact, and choose the rest from the actions after exploring.

The goal: a video without incidental scrolls, i.e. scrolls the plan doesn't ask for, often a few pixels to bring a
target or the cursor fully into view. Pick the size that avoids them, and among sizes that do, prefer a standard
aspect ratio and the smallest size, so the video has neither odd proportions nor empty space.

#### Classes

| Class   | Preset (CSS px) | Widths    | Aspect ratios (width:height) |
| ------- | --------------- | --------- | ---------------------------- |
| Mobile  | 390×694         | below 600 | 9:16, 9:19.5, 2:3            |
| Tablet  | 768×1024        | 600–1023  | 3:4, 1:1, 4:3                |
| Desktop | 1280×720        | 1024 up   | 16:9, 16:10, 3:2, 4:3        |

A width's class gives its standard heights: the width divided by each of the class's ratios, rounded up to an even
number. For width 1280: 720, 800, 854, 960.

#### Fixed and free dimensions

What the caller gives is fixed: never change it. The rest is free, and the action history decides it.

| Caller gives                                         | Starting viewport                                                                                  | Free                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------ |
| Nothing                                              | Desktop preset                                                                                     | Both                     |
| `mobile`, `tablet` or `desktop`                      | That preset                                                                                        | Both                     |
| Aspect ratio only (e.g. `16:9`, `9:16`)              | Wide ratio: desktop width; 3:4 to 1:1: tablet width; narrower: mobile width. Height from the ratio | Width, keeping the ratio |
| Width only                                           | That width; the first standard height of its class                                                 | Height                   |
| Height only                                          | The preset with the closest height, at the given height                                            | Width                    |
| Width and height, or one of them and an aspect ratio | Exactly that                                                                                       | None                     |

#### Choosing the size

1. Work out the fixed dimensions and the starting viewport from the table, and explore at that size.
2. After exploring, read `page.presenter.getActions()` and keep only the actions of the final scenario. `maxY` and
   `maxX` are the height and width each action needs; `scrollY` and `scrollX` show which actions scrolled.
3. Sort out the scrolls: intentional ones (the plan scrolls, or a target far down the page, e.g. at 2400 px in a
   720 px viewport) stay. The others are incidental: the needed height is the largest `maxY` among them and the
   actions that didn't scroll.
4. When the height is free, choose it in this order:
   - The smallest standard height of the width's class that fits the needed height, even when it's lower than the
     starting height.
   - When none fits, or the one that fits leaves much empty space (over about 15% above the needed height), the
     needed height rounded up to an even number.
   - When the needed height is far beyond the class (e.g. a 390 px wide page that needs 1600 px), the scrolling is
     part of the page: keep the starting height.
5. When the width is free and `maxX` shows clipping, or a wider layout reflows into fewer scrolls, increase it by up
   to 10%, starting at 5%. Then choose the height again for the new width. Keep the class's ratios even when the
   new width crosses into another class.
6. With only an aspect ratio given, scale both dimensions up together when the actions need more room, keeping the
   ratio (within even rounding).
7. Rehearse the chosen size (point 9 in "Walk through the plan").

#### Examples

- No viewport given, actions need 650 px: 1280×720 (16:9) stays, the smallest desktop height.
- No viewport given, actions need 780 px: 1280×800 (16:10).
- No viewport given, actions need 724 px: 1280×800 leaves 10% empty space, so 1280×800. Needing 860 px: 960 leaves
  12%, so 1280×960 (4:3).
- Width 960, actions need 700 px: 960×720 (4:3), lower than the starting 960×1280.
- Width 960, actions need 1000 px: 1280 leaves 28% empty space, so 960×1000.
- `mobile`, actions need 650 px: 390×694 (9:16) stays. Needing 800 px: 390×846 (9:19.5).
- `9:16`, no width: 390×694. Actions need 900 px: 506×900, still about 9:16.
- Desktop, a target at 2400 px and the rest within 700 px: 1280×720, the target scrolls into view.

### Rehearse consecutive scrolls

Before recording, rehearse at the final viewport size, including a fixed size. Use `getActions()` to find
consecutive small incidental scrolls in the same direction. If the targets stay in place and fit together in
the same scroller with room for the cursor and captions, add one smooth scroll to the group's final position
before the first affected action. Let it settle. Rehearse again from the initial state and verify that the
targets and overlays are visible, the checks pass, and the affected actions report zero scroll.

### File uploads and dialogs

The CLI turns every file chooser and dialog into a "modal state": `run-code` returns early while its code keeps
running, and every later command fails until it's handled. The helpers and `scenario` take them over while they run,
so the scenario runs in one go. Declare each one on the click that opens it, with `click`'s `dialog` option (see
[presenter-lib.md](references/presenter-lib.md)).

- **Declare it on the click, including during exploration.** Never click the trigger directly, use
  `waitForEvent('filechooser')` or `page.on('dialog')`, or the CLI's `upload` and `dialog-*` commands.
- **Write down each dialog's type and exact message while exploring:** the click fails when the real one differs.
- **Use only files the caller supplies** (see "Files" in "Inputs"), with absolute paths. Never create, pick, or
  download a file yourself. Use only filenames in captions, `plan.md`, and the report.
- **The upload's check waits for what the app shows for the files** (e.g. the attached image's preview, the imported
  rows) and asserts their exact count, which also catches a duplicate. It may take seconds to show: never upload
  again because it's late.
- **If a modal state shows anyway** (`### Modal state` in the output, or commands failing with "does not handle the
  modal state"), don't retry: run `playwright-cli close`, then `cleanup.js` in a new session.

### A page in a new tab

When a step opens a new tab, its action starts waiting for the tab (the page's `popup` event) before the click, and
returns the tab. `step` returns it too: keep it in a variable for the steps that follow.

- Keep everything in one scenario file. Call the helpers through `page.presenter`, with locators from the new tab,
  and pass the tab to `highlightPageHeading`.
- While exploring, `tab-list` and `tab-select <n>` switch the tab that `run-code` and `snapshot` see: after
  `tab-select 1`, `page` in `run-code` is the new tab, and `page.presenter` works there too.
- Once the video moves to a new tab, it stays there: don't close the tab or go back to an earlier one. Each tab
  records its own video, and step 5 ("Trim the video and convert it") joins them in the order the tabs opened. If
  the plan needs to go back, open that page again in the new tab with `goto`.

### Cleanup

Leave the app's data as you found it: undo exactly what this run added or changed (while exploring, with `setup.js`
and in the scenario), and leave everything else as it was.

- Before step 3 ("Explore") changes any data, note what the app already has, so you can tell this run's data apart.
- Write the cleanup to `cleanup.js` in the output dir: one function expression for `run-code` that undoes this run's
  changes with whatever the app offers (its API, its UI) and is safe to run again. Like the setup, it builds URLs
  from `page.url()`, not a fixed origin.
- Make it work from a fresh session: it finds this run's data itself (e.g. through the API, by the names this run
  gave it), or you write the created ids into it (e.g. read from the URL after creating). Never rely on the session
  that created the data: a stuck session has to be closed first.
- **Run it right before every `playwright-cli close`**: after exploring, and after each attempt, once you've looked at
  the page. Never in `scenario.js` or while the video records: the video shows the feature, not the cleanup.
- When the run changes no data, skip `cleanup.js`. When the cleanup can't undo something, say in the report what's
  left and why.

## 4. Record video

Each recording is an **attempt**; make at most as many as the attempts input says. Finish all rehearsals before
opening the recording session. Run `scenario.js` in the recording session only after `video-start`. If it runs
earlier, treat that session as another rehearsal. Run `cleanup.js` if the rehearsal changed data, close the browser,
and start again at step 1.

For each attempt:

1. Run `playwright-cli close` and open a fresh headless browser session unless the caller requested a visible
   browser or high density. Follow the scenario's header comment to set the viewport and open the first page with
   the values from step 3 ("Explore"). Run `setup.js` if present, load the
   presenter helpers, and wait for the starting state to render. Reserve `scenario.js` for step 3 below, after
   `video-start`. When cleanup couldn't restore data changed during exploration or an earlier attempt, record the
   state the app shows and say so in the report.
2. Run `playwright-cli video-start <video path> --size <width>x<height>` with the viewport dimensions (twice
   those dimensions with high density). Add `--fps <frame rate>` to every attempt when the caller provides a frame rate. Without
   `--size`, the video is shrunk to fit 800×800 and small text gets blurry. Always record, even when exploring found
   the feature broken or the page didn't load: then the video shows that state.
3. Run the whole scenario once, `playwright-cli run-code --filename <scenario path>`, so the video has no
   pauses between steps. It returns the steps that passed, or the error of the step that failed.
4. Run `playwright-cli video-stop`, then check that the video file exists. Each tab the scenario opened has its
   own video next to it: the first tab records to `video.webm`, and the tabs it opens to `video-1.webm`,
   `video-2.webm`, … in the order they opened. Leave them there for step 5 ("Trim the video and convert it"), and
   delete them with the video when an attempt is dropped.

When the scenario passes, that video is the one: run the cleanup, then `playwright-cli close`. When it fails,
telling a real bug from a broken script is your job. Before the cleanup and closing the browser, look at the page as
the failure left it: `snapshot`, and try locators and values with `run-code`. The video is already saved and this
attempt's video is dropped, so you may click and scroll.

- **The script is wrong** (a locator, timing, an expected value, a step that doesn't fit the page): fix
  `scenario.js`, delete the video and start the next attempt.
- **The app is wrong** (the page really doesn't reach the step's goal): end the scenario at that step as step 3
  ("Explore") says, delete the video and make the next attempt the last one, so the video shows the failure.

When no attempts are left, keep the last video and report the failure.

When recording is done, use the final video to mark the steps in `plan.md`. Put the mark right after the step
number (`1. ✅`). Use ✅ for steps that reached their goal, including an expected bug. Use ❌ for a failed step, and
note what the page showed, e.g. "**Failed:** shows 2 items". Leave any steps that didn't run unmarked.
For example:

```markdown
1. ✅ Open `/` and show the page heading. Caption: "Todos page".
2. ❌ Highlight the counter, "3 items". Caption: "3 todos, 1 done".
   **Failed:** shows 2 items. Highlighted in red, caption: "2 todos, expected 3".
3. Highlight "Walk the dog", checked. Caption: "Done already".
```

## 5. Trim the video and convert it

When `ffmpeg` is on the PATH and the caller isn't handling trimming, run
`node <skill-dir>/scripts/post-process.mjs <video path>`. Add `--max-mb <size limit>` if there is a size limit,
`--format webm` if the requested format is WebM, and `--no-fade-out` if the user asks to skip the fade-out. The script
shortens still stretches (e.g. while the first page loads), fades out the ending, applies the size limit, and converts
the video to the requested format (see the script's header).

Pass only the first video. The script joins each additional tab's recording (`video-<N>.webm`) at the point where
that tab opened, then deletes the additional files. Use the first path the script prints as the final video path
(e.g. `<video name>.mp4`). Run the script once per video because a second run would shorten the same stretches again.

Use the `ffmpeg` on the PATH. The build in Playwright's browser cache (`ms-playwright/ffmpeg-*`) lacks the filters
and encoders the script needs. Without FFmpeg, skip this step and report that the video is an untrimmed WebM file
and that installing FFmpeg would allow post-processing.

## 6. Report

When the run stopped before recording (e.g. a missing file to upload), start the report with "Not recorded:" and
the reason, then what the caller needs to provide; leave out the video and scenario.

Report to the caller:

- **App changes:** first, so the viewer knows the video doesn't show the app as is. When you changed the app's
  source code, data (beyond what `setup.js` adds) or config, or mocked something (at the user's request), list each briefly, e.g. "Mocked
  `GET /api/todos` to return 20 todos". Leave it out when you changed and mocked nothing.
- **Test case:** a short name of what the video proves, e.g. "The Active filter hides done todos". For a bug,
  say first whether it was reproduced (its steps passed), e.g. "Bug reproduced: adding a todo fails".
- **Steps:** what you did and checked, a few short items, e.g. "Open `/`", "Assert there are **2** todos
  in the list". Leave out signing in.
- **Checks:** whether all passed; for a failed one, what it expected and what the page showed (from a `snapshot`
  or `run-code` after it failed), and whether the feature or the check itself looks wrong (e.g. a locator found
  nothing although the page shows the element, the page didn't load, or the data needed is missing). Say so when
  you can't tell. Quote every error message the page showed word for word, e.g. "Internal Server Error".
- **Attempts:** how many recordings it took, and what you fixed in the scenario between them.
- **Video:** its path after step 5 ("Trim the video and convert it"), e.g. the `.mp4`, as a link.
- **Plan:** the path of `plan.md`, as a link.
- **Scenario:** the path of `scenario.js`, as a link.
- **Cleanup:** what the cleanup undid, and what this run left changed in the app and why. Leave it out when the run
  changed no data.
- **Follow-up:** the coverage list's follow-ups, each as a short request the user can send for another video, e.g.
  "show the Completed filter". Leave it out when there are none.
- **Git:** the suggestions to ignore `recordings/` and `.playwright-cli/` (see "Inputs" and "Running the CLI"),
  e.g. "Add `/recordings/` and `.playwright-cli/` to `.gitignore`". Leave it out when there are none.
