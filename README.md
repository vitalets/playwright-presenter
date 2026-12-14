# playwright-presenter

[![lint](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml)
[![test](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/playwright-presenter)](https://www.npmjs.com/package/playwright-presenter)
[![license](https://img.shields.io/npm/l/playwright-presenter)](https://github.com/vitalets/playwright-presenter/blob/main/LICENSE)

Agent skill and Playwright library for polished demo videos of web apps.

**Example prompt (inside a pizza project):**

```text
Use playwright-presenter to make a video of ordering a pizza.
```

**Check the generated video:**

https://github.com/user-attachments/assets/cfea7c6f-f9d3-4eda-a91f-980ad171d616

## Use cases

| Use case              | Example prompt                                                           |
| --------------------- | ------------------------------------------------------------------------ |
| Pull request evidence | _record a video of the new dark mode toggle from this branch_            |
| Bug reports           | _reproduce the bug where the cart total doesn't update…_                 |
| Release notes         | _make a video of the features added since v1.2_                          |
| Demos                 | _demo the checkout flow from the landing page to the order confirmation_ |
| Docs                  | _record a video guide on inviting a team member_                         |

You can also provide the exact scenario steps:

```text
Use playwright-presenter to make a video of ordering a pizza:

1. Open the pizza menu, caption: "Pizza menu".
2. Highlight the available pizza cards.
3. Select the first pizza.
4. Increase the quantity to 2.
5. Add the pizzas to the cart.
```

## What Presenter adds

- Auto highlights with generated captions
- Smooth pointer movement and click ripples
- Auto-scrolling
- Character-by-character typing
- File uploads and dialogs handling
- Automatic video trimming (skill)
- Multi-tab scenarios (skill)

## How to use

### Install the `playwright-presenter` skill

Global installation (the skill will be available in any project):

```bash
npx skills add --global vitalets/playwright-presenter
```

Project-level installation:

```bash
npx skills add vitalets/playwright-presenter
```

Requires [Playwright CLI](https://playwright.dev/agent-cli/introduction) **1.59+**. If it's missing, the skill will suggest installing it.

### Ask your agent to make a video

Mention the `playwright-presenter` skill and describe what to present:

```text
Use playwright-presenter to <what to present>
```

Or invoke the skill explicitly using your agent's syntax:

- **Claude Code**: `/playwright-presenter ...`
- **Codex**: `$playwright-presenter ...`

### How the skill works

1. **Collect context:** Review the user prompt, source code, and diff.
2. **Plan:** Write the steps in `plan.md`.
3. **Explore:** Run the app and try the steps from the `plan.md`, writing the script in `scenario.js`.
4. **Record video:** Replay the script in the browser with recording enabled and save it as `video.webm`.
5. **Post-process:** Use FFmpeg to cut idle time and export the final video as `video.mp4`.

### Skill inputs

Describe a feature, user flow, or bug. The other inputs are optional.

| Input                      | Default                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| What to show               | The user's request                                                         |
| App URL                    | The agent checks he project source and starts the app if needed.           |
| How to auth                | The agent tries to re-use the auth from your Playwright tests if possible. |
| Output dir                 | `recordings/<date>/recording-<N>/`                                         |
| Video size                 | 1280 px wide, with a height that fits the steps                            |
| Frame rate                 | 25 fps                                                                     |
| Video format (MP4 or WebM) | MP4                                                                        |
| Size limit (MB)            | -                                                                          |

You can also change any other parameter of the video, e.g. cursor size, [high density](#high-density-recordings),
or no fade-out at the end: just ask.

Example prompt with inputs:

```text
Make a video of creating todo items:
- app: http://localhost:3000
- screen: 1920×1080
- save to docs/videos
- max size 10 MB
```

### Output

Each run writes artifacts to its output directory:

```text
recordings/2026-12-01/recording-1/
├── plan.md       # the steps the video shows
├── scenario.js   # the Playwright script that recorded the video
└── video.mp4     # the final video
```

### Authentication

If the app needs sign-in, the agent signs in before recording, so the video shows the app, not the sign-in page:

- **Reuse your browser's sign-in.** Most apps are already signed in in your own Chrome. Ask the agent to reuse it: it
  copies only that app's session from your browser, then records in a separate, clean browser. Chrome asks you to
  allow the connection.

  ```text
  playwright-presenter: ...
  - Reuse the sign-in from my Chrome.
  ```

  This needs Chrome 144+ with remote debugging switched on at `chrome://inspect/#remote-debugging`.

- **Reuse your end-to-end tests' sign-in.** When the project has Playwright tests, the agent can sign in the same way
  they do: a saved storage state, a setup project, or test user credentials. This is done automatically.

### Video trimming

The skill automatically cuts the pauses left by the agent thinking between steps and converts the video to MP4.
When the scenario opens new tabs, each tab is recorded to its own file, and they are joined into one video.
This requires a full `ffmpeg` on `PATH`; without it, the video stays
untrimmed WebM.

### High density videos

By default, Playwright records videos at standard pixel density.
If you have a HiDPI (Retina) display, you can request **high density** for sharper text and UI details:

```text
playwright-presenter: make a video of ordering a pizza.
- video width 960
- high density
- 30 fps
```

**Notes:**

- Recording at 2× density opens a real browser window.
- Scrollbars may appear in the video.
- Video files are larger.

### Approve before recording

Ask the agent to stop and show you the steps before it records:

```text
playwright-presenter: ...
Show the plan for my approval.
```

The agent stops and waits for your OK, then records. You choose when it stops:

- **After planning** (the default): the agent reads the app's source and writes the steps to `plan.md`, without opening the app. Use this to check the scenario quickly, before any browser runs. It's quick, but menu names and expected texts are guesses from the source and can still change.
- **After exploration**: say "approve after exploring". The agent first runs the steps on the live app without recording, then shows the checked `plan.md`. What you approve is what the video will show.

## Library

You can use the `playwright-presenter` library to get highlight APIs in your Playwright scripts.

### Install

```bash
npm i -D playwright-presenter
```

Requires Playwright 1.59+.

### Usage

```ts
import { test } from '@playwright/test';
import { Presenter } from 'playwright-presenter';

test.use({ video: 'on' });

test('add a todo', async ({ page, context }) => {
  const presenter = new Presenter(context);
  await page.goto('/');
  await presenter.highlightPageHeading('Todos page');
  await presenter.fill(page.getByPlaceholder('What needs to be done?'), 'Buy milk');
  await presenter.click(page.getByRole('button', { name: 'Add' }));
  await presenter.highlight(page.getByRole('listitem'), 'New todo added');
});
```

The presenter shows visuals only on pages that record a video, so the same spec also runs fast as a normal test.

## API

### `new Presenter(context, options?)`

Creates a presenter for the pages of the browser context, including the ones opened later (e.g. a link that opens a
new tab), and shows a pointer on each. Helpers act on the page of their locator. On a page opened from another one,
the pointer starts where it was on that page.

```ts
const presenter = new Presenter(context, { moveMs: 600 });
```

### `highlightPageHeading(caption?, page?)`

Highlights the page's main heading with a caption, e.g. `'Todos page'`, so viewers know which page they
are on. A shortcut for the call made on every page: it finds the heading itself (the highest-level, topmost visible
one, e.g. a dialog's heading rather than the page's behind it). Without `page`, it's the active page: the one opened
last or the one the last helper acted on, whichever came later.

### `highlight(locator, caption?, options?)`

Highlights all visible matches with a caption, scrolling to them if needed: the way to point viewers at what a step
checks. Options:

- `style: 'normal' | 'error'`: `'error'` paints the highlight red, for an element that shows a wrong value. Default
  `'normal'`.
- `area: 'auto' | 'text' | 'box'`: what to select of each element. Default `'auto'`: a single element that draws no
  box of its own (no background, shadow, or left or right border, e.g. a paragraph or an underlined title) only where
  its text is, otherwise the whole element; several matches always whole. `'text'` selects only the text, even of an
  element with a border or background. `'box'` selects the whole element, even one that draws no box.

### `click(locator, caption?, { dialog? })`

Moves the pointer to the element, shows the caption, if any, and clicks with a ripple, so viewers see where the click
happens and why.

`dialog` declares the file chooser or JS dialog the click opens, and how to answer it. Real ones never show in a
recording, so the presenter draws a big, simple one, with the pointer picking the files or pressing the answer, then
answers the real one the same way:

| `dialog`                                                                      | Draws                          |
| ----------------------------------------------------------------------------- | ------------------------------ |
| `{ type: 'upload', files }`                                                   | A file picker, then "Open"     |
| `{ type: 'alert', message }`                                                  | The message and "OK"           |
| `{ type: 'confirm', message, accept }`                                        | The message, "Cancel" and "OK" |
| `{ type: 'prompt', message, accept: true, text }` or `{ ..., accept: false }` | A text field typed into        |
| `{ type: 'beforeunload', accept }` (leaving a page with unsaved changes)      | "Leave site?", "Leave"         |

`files` is an absolute path or an array of them. The click fails when it opens no such dialog within 5 s, or the
real one has another type or message; a JS dialog is dismissed then.

```ts
await presenter.click(page.getByRole('button', { name: 'Import' }), 'Import todos', {
  dialog: { type: 'upload', files: '/path/to/todos.txt' },
});
await presenter.click(page.getByRole('button', { name: 'Delete all' }), undefined, {
  dialog: { type: 'confirm', message: 'Delete all todos?', accept: true },
});
```

### `hover(locator, caption?)`

Moves the pointer to the element, shows the caption, if any, and hovers, e.g. to open a menu or a tooltip on screen.

### `fill(locator, text, caption?)`

Clicks the field like `click`, clears it, then types the text key by key, so viewers watch it being typed. Without a
recording, it's a plain instant `fill()`, so the test stays fast.

### `scenario(body)`

Runs a scenario as numbered steps, so a failure says which step broke. `body` gets a `step(title, action, check?)`
function that runs the action, then the check that waits for what the step should show, and returns what the action
returned (e.g. a tab it opened); the check gets it too.

```ts
const steps = await presenter.scenario(async (step) => {
  await step('Show the Todos page', () => presenter.highlightPageHeading('Todos page'));
  await step(
    'Keep only active todos',
    () => presenter.click(page.getByRole('button', { name: 'Active' })),
    () => page.getByText('2 active items').waitFor(),
  );
});
/*
 [
   '1. Show the Todos page: Highlighted 1 element(s).',
   '2. Keep only active todos: Clicked.'
 ]
*/
```

It returns the steps that passed, each with its action's message. A failed step throws an error with its number and
title, whether its action or its check failed, and the steps that passed before it, e.g.
`Step 2 (Keep only active todos), check: Timeout 30000ms exceeded.`

While it runs, the presenter handles file choosers and dialogs itself, so they don't stop playwright-cli's `run-code`
midway. One that no click declares (see [`click`](#clicklocator-caption--dialog-)) fails its step: a dialog is
dismissed, and the error shows the declaration to add. The helpers do the same while they run.

### `setOptions(options)`

Changes [options](#options) after creation. When using playwright-cli, it's the only way to set options: the bundle
creates the presenter, and `run-code --filename` can't pass it arguments.

### `getOptions()`

Returns the current [options](#options) with defaults applied.

### `dispose()`

Removes the pointers and overlays, and stops following new pages.

### Matching

Helpers wait for a visible match like Playwright's actions do, up to the page's default timeout (see
[`page.setDefaultTimeout()`](https://playwright.dev/docs/api/class-page#page-set-default-timeout)), and ignore hidden
ones. `highlight` accepts several matches; `click`, `hover` and `fill` need exactly one.

## Options

| Option         | Default                     | Description                                                                                                                                                      |
| -------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colors`       | yellow highlight, red error | `{ highlight?: { caption, fill }, error?: { caption, fill }, ripple? }`                                                                                          |
| `font`         | system sans-serif           | Fallback caption font, used after the page's own font.                                                                                                           |
| `cursorSize`   | `40`                        | Hand pointer size, px.                                                                                                                                           |
| `moveMs`       | `800`                       | Pointer move duration.                                                                                                                                           |
| `fadeMs`       | `450`                       | Fade in/out duration.                                                                                                                                            |
| `startPauseMs` | `1500`                      | Pause before the first helper on a page, so viewers see the page first.                                                                                          |
| `enabled`      | `'auto'`                    | `'auto'`: visuals on pages that record a video (`page.video()`). `false`: helpers only perform the actions. `true`: always, e.g. with `page.screencast.start()`. |

## License

[MIT](LICENSE)
