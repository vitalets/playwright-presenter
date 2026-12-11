# playwright-presenter

[![lint](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml)
[![test](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/playwright-presenter)](https://www.npmjs.com/package/playwright-presenter)
[![license](https://img.shields.io/npm/l/playwright-presenter)](https://github.com/vitalets/playwright-presenter/blob/main/LICENSE)

Agent skill and Playwright library for creating polished demos of web apps. Describe the flow in a prompt, and the agent records the video.

**Example prompt (for a todo list project):**

```text
/playwright-presenter make a video of creating todo items
```

**Generated video:**

https://github.com/user-attachments/assets/ffe7abfd-2a7a-4f5d-ac77-3ad1ec57a13d

## Use cases

- **Pull requests**: attach video evidence of a feature or fix
- **Bug reports**: record the steps to reproduce a bug
- **Release notes**: show what's new in a release
- **Demos**: present a prototype to stakeholders
- **Docs**: create step-by-step video guides for users

## What Presenter adds

- Smooth pointer movement and click ripples
- Smart selection with captions
- Auto-scrolling
- Character-by-character typing
- Automatic video trimming (skill)
- Multi-tab scenarios (skill)

## How to use

### Install the skill

Install the `playwright-presenter` skill to your project:

```bash
npx skills add vitalets/playwright-presenter
```

### Ask your agent

Prompt format:

```text
/playwright-presenter <what to present>
```

### Skill inputs

Everything except the request is optional; the agent infers the rest from your project.

| Input        | Default                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| What to show | Your request: a feature, user flow or bug. The agent inspects the app code to find the pages, navigation and data to show. |
| App URL      | Detected automatically from the project; the agent starts the app if it isn't running.                                     |
| Auth         | Storage state file, test credentials, or found in the project.                                                             |
| Output dir   | `recordings/<date>/recording-<N>/`                                                                                         |
| Video size   | 1280 wide, with the height that shows the steps without scrolling. Give width×height, or only a width.                     |
| High density | Off. Ask for it to record at 2×, see [High density recordings](#high-density-recordings).                                  |
| Size limit   | None. Give it in MB to fit an attachment limit.                                                                            |
| Video format | MP4 (`webm` also supported)                                                                                                |
| Attempts     | 3                                                                                                                          |
| Cursor size  | 40 px                                                                                                                      |

Example prompt with inputs:

```text
/playwright-presenter creating todo items.
- app: http://localhost:3000
- screen: 1920×1080
- max size 10 MB
- save to docs/videos
```

### Output

Each run writes artifacts to its output directory:

```text
recordings/2026-12-01/recording-1/
├── video.mp4     # the final video
├── plan.md       # the steps the video shows
└── scenario.js   # the Playwright script that recorded the video
```

### Video trimming

The skill automatically cuts the pauses left by the agent thinking between steps and converts the video to MP4.
When the scenario opens new tabs, each tab is recorded to its own file, and they are joined into one video.
This requires a full `ffmpeg` on `PATH`; without it, the video stays
untrimmed WebM.

### High density recordings

By default the video has one pixel per CSS pixel, so it looks soft on HiDPI (e.g. Retina) screens. Ask for high
density to record at 2×: a 1280×720 page becomes a sharp 2560×1440 video.

```text
/playwright-presenter ordering a pizza.
- video width 960
- high density
```

Notes:

- 2× recording requires a headed browser and a HiDPI display.
- Headed browsers show scrollbars, and the video files are larger.

For a GitHub README, which shows videos about 830–900px wide, a 960 wide video at high density stays readable and
sharp.

## How the skill works

1. **Collect context:** Review the user prompt, source code, and diff.
2. **Plan:** Write the steps in `plan.md`.
3. **Explore:** Try the flow in the app and write the script in `scenario.js`.
4. **Record video:** Replay the script in the browser with recording enabled and save it as `video.webm`.
5. **Trim and convert:** Use FFmpeg to cut idle time and export the final video as `video.mp4`.

## Library

You can use the `playwright-presenter` library to get visuals API in your Playwright scripts.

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

### `click(locator, caption?)`

Moves the pointer to the element, shows the caption, if any, and clicks with a ripple, so viewers see where the click
happens and why.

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
| `startPauseMs` | `500`                       | Pause before the first helper on a page, so viewers see the page first.                                                                                          |
| `enabled`      | `'auto'`                    | `'auto'`: visuals on pages that record a video (`page.video()`). `false`: helpers only perform the actions. `true`: always, e.g. with `page.screencast.start()`. |

## License

[MIT](LICENSE)
