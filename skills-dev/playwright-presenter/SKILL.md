---

name: playwright-presenter
description: Records a video presentation of a web app feature or user flow with the Playwright CLI (or Playwright MCP), in the real browser, with a hand pointer, drag-selection highlights with captions and click ripples that show what happens and prove it works. Use when asked to record, demo, present or verify a feature on video, to reproduce a reported bug, or to highlight, point at or caption elements in a Playwright recording.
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

The presenter visuals (a hand pointer that moves to each target, a yellow drag-selection with a caption, a ripple
on clicks) are drawn with Playwright's screencast overlays, so they show in the video but not in the page DOM,
snapshots or screenshots of the app's own code.

`<skill-dir>` below is this skill's base directory, e.g. `.agents/skills/playwright-presenter` or
`.claude/skills/playwright-presenter`.

## Process

1. **Collect context**: resolve the inputs and read the app's source to learn where the change shows.
2. **Plan** the test case as a short tour and write it to `plan.md`.
3. **Explore** the plan on the live app, without recording, and write it down as `scenario.js`. When the plan needs
   data the app doesn't have, add it and save that code as `setup.js`; when the run changed data, write `cleanup.js`
   to undo it.
4. **Record** the scenario on video, retrying up to the attempts input. Each attempt runs `setup.js` before the
   video starts and `cleanup.js` after it ends.
5. **Trim** the video and convert it.
6. **Report** to the caller.

Throughout, leave the app's data as you found it (see "Cleanup").

## Inputs

The caller may pass any of these explicitly; infer the rest. Explicit inputs always win.

| Input        | When not given                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What to show | The user's request.                                                                                                                                                                                                                                                                                                                                                    |
| App URL      | Infer from the project: a running dev server, the Playwright config's `baseURL` or `webServer`, the dev script in `package.json`. When nothing responds there, start the app (see "Make sure the app is running").                                                                                                                                                     |
| Auth         | Given as a storage state file (load it with `state-load`), test user credentials, as _preloaded_ (the browser already starts signed in), or as the user's signed-in browser (see "Reuse the user's signed-in browser" in [auth.md](references/auth.md)). Otherwise, if the app needs sign-in, see [auth.md](references/auth.md). When it has no sign-in, just open it. |
| Output dir   | `recordings/<YYYY-MM-DD>/recording-<N>/` in the current working directory, with today's date and `<N>` the lowest number from 1 that no folder there uses yet. A folder, never a file path.                                                                                                                                                                            |
| Viewport     | Desktop. Accepts `mobile`, `tablet`, `desktop`, a width (e.g. `width 420`), a height (e.g. `height 900`), or exact width×height (e.g. `390×844`). See "Viewport presets" for initial sizes and step 3 for adjustments.                                                                                                                                                 |
| Frame rate   | 25 fps, the Playwright CLI default. Given in frames per second, e.g. `fps 30`, passed as `--fps 30` in step 4 ("Record the video").                                                                                                                                                                                                                                    |
| High density | Off. When the user asks for it (high density, HiDPI, 2×, retina), record at twice the viewport dimensions, sharp on HiDPI screens (see "High density").                                                                                                                                                                                                                |
| Size limit   | None. Given as MB, passed to the trim script (step 5, "Trim the video and convert it").                                                                                                                                                                                                                                                                                |
| Video format | MP4, which plays nearly everywhere (e.g. Jira previews it, not WebM). Given as `mp4` or `webm`, passed to the trim script (step 5, "Trim the video and convert it").                                                                                                                                                                                                   |
| Attempts     | 3: how many times step 4 ("Record video") may record the scenario, the first time included.                                                                                                                                                                                                                                                                            |
| Cursor size  | 40 (px), the presenter's default. Given as px, `scenario.js` sets it before its steps: `async (page) => { page.presenter.setOptions({ cursorSize: 48 }); return page.presenter.scenario(…); }`.                                                                                                                                                                        |
| Files        | None: only the caller gives them, as absolute paths or where to take them. See "File uploads and dialogs".                                                                                                                                                                                                                                                             |

Never create or edit `.gitignore` yourself. When you use the default `recordings/` and it didn't exist before this
run, check whether it's inside a Git repository (`git rev-parse --show-toplevel`); if it is and Git doesn't
ignore it already (`git check-ignore -q recordings`), suggest in the report adding it to `.gitignore`.

Step 1 ("Collect context") creates the output dir. Put the plan (`plan.md`), scenario (`scenario.js`), optional data
setup (`setup.js`) and cleanup (`cleanup.js`), and recorded video (`video.webm`) there. Step 5 ("Trim the video and
convert it") converts the video to the requested format.

### Viewport presets

| Preset  | Width×height (CSS px) |
| ------- | --------------------- |
| Mobile  | 390×844               |
| Tablet  | 768×1024              |
| Desktop | 1280×720              |

Use the named preset as the starting viewport. When the caller gives one dimension, choose the preset closest
to that dimension and scale its other dimension by the same proportion, rounding the calculated dimension up
to an even number. Break ties in favor of the smaller preset dimension. Keep any supplied dimensions exact.

### High density

Headless Chromium records at 1× only, so a high density recording runs a visible (headed) browser at 2×. Before each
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

### Make sure the app is running

Before opening the browser, check that the app's URL responds (e.g. `curl -sf -o /dev/null <url>`). If it doesn't,
start it yourself; don't ask the user to:

1. Find how the project starts the app: its README or docs, `package.json` scripts (`dev`, `start`, `preview`), a
   `Makefile`, `docker-compose.yml`, or the equivalent for its language. Use the documented command and port.
2. Install dependencies first if they're missing (e.g. no `node_modules`), with the project's package manager.
3. Start it in the background and wait until the URL responds, up to a minute or two. If it fails, read its output
   and fix how you start it (e.g. the wrong port or command), or report it. The server may move to another port when
   the default one is busy: use the URL it prints.
4. Stop the app, with any processes it spawned, before you write the report, whether the recording passed or failed.
   Leave it running only when it was already running before you started.

## Asking the user

Some things only the user can give or allow: a file to upload, a way to sign in, installing the CLI. When the run
needs one:

- With a tool for asking the user (e.g. `ask_user`), unless the `CI` environment variable is set or the caller said
  not to ask: ask, and wait for the answer.
- Otherwise: don't wait for an answer that can't come. Stop, and report what's missing and how to provide it, so the
  caller can run again with it.

## Running the CLI

The CLI keeps its files in a `.playwright-cli/` directory. Like `recordings/` (see "Inputs"), never add it to
`.gitignore` yourself: when it didn't exist before this run and is inside a Git repository that doesn't ignore it
already (`git check-ignore -q .playwright-cli`), suggest in the report adding `.playwright-cli/` to `.gitignore`.

The presenter requires Playwright's `page.screencast.showOverlay` API (introduced in Playwright 1.59) for the
pointer, highlights, captions, and click ripples. Try `playwright-cli` when it's on the PATH. For the project-local
fallback, check `npx --no-install playwright --version` for 1.59 or newer and confirm the bundled CLI is available
with `npx --no-install playwright cli --help`. The commands below use `playwright-cli`.

Loading `scripts/presenter.js` before recording checks the overlay API on the actual browser session, including
when using the standalone CLI or Playwright MCP. If the standalone CLI fails this check, try the project-local
CLI. If neither CLI is usable, don't install anything on your own: ask the user to approve
installing it globally with `npm install -g @playwright/cli@latest` (see "Asking the user"), run that only after
they approve, and stop and report when they decline. Run its commands one at a time, never in parallel: they all
drive the same browser.
`playwright-cli --help` and `playwright-cli <command> --help` list the rest.

**Wait like Playwright's auto-waiting.** Pages keep loading after `goto` and clicks return: lists, counters, menus
and other data appear seconds later, and until then the page may show an empty state (e.g. "No items found") or a
spinner. So every step waits for what it needs before you decide it's missing: wait for the content your plan
expects with a locator's `waitFor()`, then take the `snapshot`. Playwright actions and the presenter helpers wait for
their element the same way, all up to the page's default timeout (30 seconds). Keep that default. When one step
takes longer (e.g. a report that generates for a minute), give the wait for its result its own `{ timeout }`, in
that step's check, so the next helper finds its element already there. Wait for visible matches,
`.filter({ visible: true })`, rather than a bare `.first()`: the first match may be a hidden copy (see "Check every
locator" in step 3, "Explore"), and the wait then runs into its timeout.

**With Playwright MCP** instead of the CLI, the same steps apply: load the helpers by calling
`browser_run_code_unsafe` with `{ "filename": "<skill-dir>/scripts/presenter.js" }`, then call them with
`browser_run_code_unsafe` and
`{ "code": "async (page) => { await page.presenter.highlightPageHeading('Todos page'); }" }`, and run the scenario
with `{ "filename": "<scenario path>" }`.

## Presenter helpers

`<skill-dir>/scripts/presenter.js` adds the helpers to the page as `page.presenter`. If the `playwright-presenter`
npm package is installed, `require.resolve('playwright-presenter/presenter.js')` returns the path of the same file.

```bash
playwright-cli run-code --filename <skill-dir>/scripts/presenter.js
```

- Load it after `goto` and before `video-start`. It prints `Installed page.presenter: …`.
- Load it once, on the first page. It survives navigations and follows new tabs: a tab the app opens (a link with
  `target="_blank"`, `window.open`) gets its own pointer, and the helpers act there when given its locators (see
  "A page in a new tab"). Loading it twice is safe: the old pointers are removed.

Call the helpers with `playwright-cli run-code "async page => { … }"` (one line), e.g.
`await page.presenter.highlight(page.getByRole('listitem'), '3 todos, 1 done')`. The first five act on the page: they
are async and return a short message.

```js
page.presenter.highlightPageHeading(caption, page?)
page.presenter.highlight(locator, caption, { style?, area? })
page.presenter.click(locator, caption?, { dialog? })
page.presenter.hover(locator, caption?)
page.presenter.fill(locator, text, caption?)
page.presenter.scenario(async (step) => { await step(title, action, check?) })
page.presenter.setOptions(options)
```

- `highlightPageHeading(caption, page?)` drags a selection over the page's main heading and shows the caption, so
  viewers see which page they're on. Pass the page when it's a new tab.
- `highlight` drags one selection over the area of every element the locator matches (scrolling along when they
  don't fit on screen, and stopping a gap above the bottom), then shows the caption, and keeps the page still
  meanwhile. The caption goes inside the visible selection when there's enough room around it. Otherwise it goes
  outside the selection wherever there's room.
  Add no captions of your own. Options:
  - `{ style: 'error' }`: the selection and caption are red instead of yellow, for something wrong on the page (see
    "Highlight what's wrong in red").
  - `{ area }`: what to select. By default (`'auto'`), a single matched element that draws no box of its own (no
    background, shadow, or left or right border, e.g. a paragraph or an underlined title) is selected only where its
    text is, not across its full width, and anything else whole. Several matched elements are always selected whole.
    `{ area: 'box' }` selects the whole element; `{ area: 'text' }` only its text, even when it has a border or
    background (e.g. a card).
- `click`, `hover` and `fill` do the action, with the pointer moving there first and a ripple on clicks. With a
  caption, they rest the pointer on the element and show the caption next to it, without a selection, then act.
- `click` with `{ dialog }` declares the file chooser or dialog the click opens, and how to answer it. The viewer
  sees a drawn one answered by the pointer, then the real one is answered the same way (see "File uploads and
  dialogs").
- `scenario` runs the steps of the video in order and reports them (see point 7 of step 3, "Explore").
- `setOptions` changes the look and pace, e.g. `{ moveMs: 600, cursorSize: 48, colors: { ripple: '#38bdf8' } }`.
- `highlight` takes any number of matches; `click`, `hover` and `fill` need exactly 1 visible match. Hidden
  matches (e.g. a mobile copy of a menu) are ignored. All of them throw if nothing visible matches within the
  timeout. The errors say what's wrong:
  - `no visible element matches … (2 hidden matches)`: the element exists but isn't shown. Open the menu, tab or
    section that shows it first, with a helper so the viewer sees it. Without a hidden count, nothing matched: fix
    the locator.
  - `the locator must match exactly 1 visible element, it matches 2`: make the locator more specific (see "Check
    every locator" in step 3, "Explore").

## File uploads and dialogs

The CLI turns every file chooser and dialog into a "modal state": `run-code` returns early while its code keeps
running, and every later command fails until it's handled. The helpers and `scenario` take them over while they run,
so the scenario runs in one go. Declare each one on the click that opens it:

```js
page.presenter.click(locator, caption, { dialog: { type: 'upload', files: '/abs/path/todos.txt' } });
page.presenter.click(locator, caption, { dialog: { type: 'confirm', message: 'Delete "Milk"?', accept: true } });
```

`dialog` is one of `{ type: 'upload', files }` (an absolute path or an array of them), `{ type: 'alert', message }`,
`{ type: 'confirm', message, accept }`, `{ type: 'prompt', message, accept: true, text }`,
`{ type: 'prompt', message, accept: false }` or `{ type: 'beforeunload', accept }` (leaving a page with unsaved
changes; `accept` leaves).

- **Declare it on the click, also while exploring:** never click the trigger plainly, use
  `waitForEvent('filechooser')` or `page.on('dialog')`, or the CLI's `upload` and `dialog-*` commands. An undeclared
  one fails the step (a dialog is dismissed), and the error shows the declaration to add.
- **Write down each dialog's type and exact message while exploring:** the click fails when the real one differs.
  `beforeunload` has no message: browsers show their own.
- **Files come only from the caller** (see "Files" in "Inputs"), as absolute paths: never create, pick or download
  one yourself. Name only the file names, not their paths, in captions, `plan.md` and the report.
- **The upload's check waits for what the app shows for the files** (e.g. the attached image's preview, the imported
  rows) and asserts their exact count, which also catches a duplicate. It may take seconds to show: never upload
  again because it's late.
- **If a modal state shows anyway** (`### Modal state` in the output, or commands failing with "does not handle the
  modal state"), don't retry: run `playwright-cli close`, then `cleanup.js` in a new session.

## Cleanup

Leave the app's data as you found it: undo exactly what this run added or changed (while exploring, with `setup.js`
and in the scenario), and leave everything else as it was.

- Before step 3 ("Explore") changes any data, note what the app already has, so you can tell this run's data apart.
- Write the cleanup to `cleanup.js` in the output dir: one function expression for `run-code` that undoes this run's
  changes with whatever the app offers (its API, its UI) and is safe to run again.
- Make it work from a fresh session: it finds this run's data itself (e.g. through the API, by the names this run
  gave it), or you write the created ids into it (e.g. read from the URL after creating). Never rely on the session
  that created the data: a stuck session has to be closed first.
- **Run it right before every `playwright-cli close`**: after exploring, and after each attempt, once you've looked at
  the page. Never in `scenario.js` or while the video records: the video shows the feature, not the cleanup.
- When the run changes no data, skip `cleanup.js`. When the cleanup can't undo something, say in the report what's
  left and why.

## 1. Collect context

Resolve the inputs (see "Inputs") and create the output dir.

**Inside or outside the app's project.** Usually the skill runs inside the app's project: you can read its source,
its diff when there is one, and its end-to-end tests (e.g. how they sign in). Outside it (e.g. an empty or temporary
folder a harness runs in), none of these exist: take everything from the user's request. When the app needs sign-in
and the request gives no auth, reuse the user's signed-in browser (see [auth.md](references/auth.md)).

When the app's source is available, read it before you open the browser:

- **Where users see it.** One page is rarely enough evidence: a change in shared code (a common component, hook,
  constant or layout) shows on every page built from it. Search for where the components, functions or constants
  are used and follow the usages up to the pages that render them, to know their URLs and what they show.
- **What they see.** The exact texts, labels and states to expect.

## 2. Plan

Pick the **test case**: the one main thing the context asks to show, and the result that proves it works.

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
- **Behaviour.** When the change affects something users can change (e.g. paging, filtering, opening a dialog),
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
  what to highlight, the texts and values to expect, and the captions. No locators yet: you find them on the live
  pages while exploring.

At the end of planning, before exploring, write the plan to `plan.md` in the output dir. It's for a stakeholder
reviewing what the video will check, so keep it short and in plain words: the test case as the title, then a
`## Setup` section with a bullet list of what the test starts from (the browser size, the user it signs in as, the
data it adds or relies on, the names of the files it uploads), then a `## Steps` section with one numbered list for
the whole video. The first step opens the first page; each later page is reached by a step that navigates there
(menu and link names). Each step says what's done or highlighted, the texts and values to expect, and the caption.
Leave out the coverage list: its follow-ups go into the report. No locators or code, and never credentials or
tokens (see [auth.md](references/auth.md)). For example:

```markdown
# The Active filter hides done todos

## Setup

- Browser window at 1280×720.
- 3 todos added: "Buy milk", "Walk the dog" (done) and "Pay rent".

## Steps

1. Open `/` and show the page heading. Caption: "Todos page".
2. Highlight the counter, "3 items". Caption: "3 todos, 1 done".
3. Highlight "Walk the dog", checked. Caption: "Done already".
4. Click "Active". Caption: "Keep only active todos".
5. Highlight the counter, "2 active items". Caption: "Done todo hidden".
6. Highlight the todos, 2 of them. Caption: "2 left to do".
```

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

1. Run `playwright-cli open` (with high density, see "High density"), then `playwright-cli resize <width> <height>`.
   Use the initial viewport from "Viewport presets" or the caller's exact dimensions. With a storage state file, run
   `playwright-cli state-load <file>` before the first `goto`.
2. Run `playwright-cli goto <URL of the first page>`, wait for its data and run `playwright-cli snapshot`. If it
   lands on a sign-in page, fix the auth first. When the plan needs data the app doesn't start with (e.g. 20
   todos to make the list scroll), add it now with one `run-code` call, the **setup**, and save its code as
   `setup.js` in the output dir. Then load the helpers (see "Presenter helpers").
3. Follow the plan step by step. Look around with `snapshot` and plain Playwright in
   `playwright-cli run-code "async page => { … }"`, then write each step of the video with the helpers and run it
   right away, with its check. Do every step, including the ones that change data: step 4 ("Record video") runs
   them again in a new browser session. Track which steps scroll vertically, including in scrollable containers
   and when a step scrolls back to the top. Use those observations in point 6.
4. **Check every locator against the live page**: count its matches, and how many of them are visible. Pages
   often render hidden copies of an element (e.g. a mobile and a desktop layout), and a locator that also matches
   them makes the helpers wait for an invisible element.
   A locator for an action (click, hover, fill) must match exactly the one visible element to act on; a locator
   for a highlight must match exactly the visible elements that prove the point (e.g. the one counter, or all 3
   todos). Narrow a locator that matches more, e.g. with `.filter({ visible: true })`, a container, an exact name
   or `filter({ hasText })` on a row or list item. Prefer role, label and text locators over `aria-ref` refs, which
   change after a reload.
5. Write a **check** for each step that changes the page (opening it, a click, typing): plain Playwright that
   waits for what the step should show (a text, a value, a count of elements) and throws when it's wrong.
   Playwright Test's `expect` isn't available in `run-code`, so wait with `waitFor()`, compare values yourself and
   throw an `Error` saying what was expected and found, e.g. `expected 3 todos, got 2`. A check only reads
   the page: no clicks, scrolling or navigation. Run each check right after its step and make sure it passes.
6. **Choose the recording viewport.** Keep the initial viewport when the caller supplied both dimensions,
   scrolling is part of the scenario (such as loading the next batch in an infinite feed), or all planned
   targets already fit without scrolling. Otherwise, try increasing the height by 5% and then by up to 10% of
   the initial height, keeping the width fixed. When the caller supplied only a height, try those increases in
   width instead so content can reflow within the requested height. Round adjusted dimensions to the nearest
   even pixel within the 10% limit. Use the first candidate that point 9 verifies. The full document or feed
   height plays no role in this choice.
7. Write the **scenario** to `scenario.js` in the output dir: one function expression for `run-code` that passes
   every step to `page.presenter.scenario()` as a `step(title, action, check?)` call, in order. `action` is the
   helper call you ran in point 3, with your checked locators, and `check` the check from point 5, for the steps
   that change the page. The titles say what each step does in plain words, like the steps of the plan. The scenario
   returns the steps that passed with what their helpers returned (e.g. `No heading found.` from
   `highlightPageHeading`). A failed step throws an error with its number and title, whether its action or its check
   failed, and the steps that passed before it. Start the file with a two-line comment that names, in order, the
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

   Code outside the steps runs before the first one, so keep it to locators, which do nothing until used. End the
   file at the closing `)`, with no `;` after it: `run-code` rejects that.
8. When the run changed data, write `cleanup.js` and run it (see "Cleanup"), and check that the app shows the data
   the setup expects again.
9. **Verify any viewport adjustment before recording.** Start from the recording's initial state at each
   candidate and replay the scenario without recording. Track vertical scrolling as in point 3. Use a candidate
   only if it removes the scrolling, keeps the intended responsive layout, and passes the scenario's checks.
   Restore the initial state between rehearsals using setup and cleanup as needed. Keep the initial viewport
   when neither candidate qualifies or the scenario can't safely be replayed. Write the final viewport in
   `plan.md` and use it for the recording's `resize`, `video-start`, and high-density config.

### A page in a new tab

When a step opens a new tab, its action starts waiting for the tab (the page's `popup` event) before the click, and
returns the tab. `step` passes what the action returned to the check, and returns it: keep it in a variable for the
steps that follow.

- Keep everything in one scenario file. Call the helpers through `page.presenter`, with locators from the new tab,
  and pass the tab to `highlightPageHeading`.
- While exploring, `tab-list` and `tab-select <n>` switch the tab that `run-code` and `snapshot` see: after
  `tab-select 1`, `page` in `run-code` is the new tab, and `page.presenter` works there too.
- Once the video moves to a new tab, it stays there: don't close the tab or go back to an earlier one. Each tab
  records its own video, and step 5 ("Trim the video and convert it") joins them in the order the tabs opened. If
  the plan needs to go back, open that page again in the new tab with `goto`.

When a step fails (the page doesn't reach its goal after waiting: an expected element is missing, a value is
wrong, or an unexpected error shows), end the scenario at that step. The last step highlights in red what the page
shows instead (a wrong value, an error) or, for a missing element, the container it should be in (see "Highlight
what's wrong in red"). For a missing element, leave out the failing check: the video ends on the page without it,
and the report says what's missing.

## 4. Record video

Write the scenario in step 3 ("Explore") by the rules for the video below, then record it here.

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
- **Caption the actions that move the scenario forward** with what the step does or why ("Mark the todo as done",
  "Keep only active todos"). Don't caption routine actions, like focusing a field before typing, or an action
  whose result you highlight right after with a caption that already explains it.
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

Each recording is an **attempt**; make at most as many as the attempts input says. Finish all rehearsals before
opening the recording session. Run `scenario.js` in the recording session only after `video-start`. If it runs
earlier, treat that session as another rehearsal. Run `cleanup.js` if the rehearsal changed data, close the browser,
and start again at step 1.

For each attempt:

1. Run `playwright-cli close` and open a fresh browser session. Follow the scenario's header comment to set the
   viewport and open the first page with the values from step 3 ("Explore"). Run `setup.js` if present, load the
   presenter helpers, and wait for the starting state to render. Reserve `scenario.js` for step 3 below, after
   `video-start`. When cleanup couldn't restore data changed during exploration or an earlier attempt, record the
   state the app shows and say so in the report.
2. Run `playwright-cli video-start <video path> --size <width>x<height>` with the viewport dimensions (twice
   those dimensions with high density). Add `--fps <frame rate>` to every attempt when the caller provides a frame rate. Without
   `--size`, the video is shrunk to fit 800×800 and small text gets blurry. Always record, even when exploring found
   the feature broken or the page didn't load: then the video shows that state.
3. Run the whole scenario once, `playwright-cli run-code --filename <scenario path>`, so the video has no
   pauses between steps. It returns the steps that passed, or an error naming the step that failed, whether its
   action or its check did, and the steps that passed before it.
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

When recording is done, mark every step in `plan.md` by the final video, right after its number (`1. ✅`): put ✅
on each step that passed (reached its goal, an expected bug included) and ❌ on the step that failed, followed on the
failed step by what the page showed, e.g. "**Failed:** shows 2 items". Steps that didn't run after a failure stay
as written, without a mark.
For example:

```markdown
1. ✅ Open `/` and show the page heading. Caption: "Todos page".
2. ❌ Highlight the counter, "3 items". Caption: "3 todos, 1 done".
   **Failed:** shows 2 items. Highlighted in red, caption: "2 todos, expected 3".
3. Highlight "Walk the dog", checked. Caption: "Done already".
```

## 5. Trim the video and convert it

Unless the caller trims it, and only when `ffmpeg` is on the PATH, run
`node <skill-dir>/scripts/post-process.mjs <video path>`, adding `--max-mb <size limit>` when there is one,
`--format webm` when the video format is WebM, and `--no-fade-out` when the user asks for no fade-out. It shortens
the still stretches (e.g. while the first page loads), fades the end out,
fits the size limit and converts the video to the video format (see the script's header). Pass only the first
video: the script joins the videos of the other tabs, `video-<N>.webm`, into it, each from where its tab opened, and
deletes them. The WebM recording is
replaced by e.g. `<video name>.mp4`, the path the script prints first: that's the video path from now
on. Run it once per video: a second run would cut the shortened stills again. Use the `ffmpeg` on the PATH, not the
build in Playwright's browser cache (`ms-playwright/ffmpeg-*`): it's stripped down for recording and lacks the
filters and encoders this needs. Without FFmpeg, skip this step and say the video is untrimmed and still WebM, and
that installing ffmpeg would fix it.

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
