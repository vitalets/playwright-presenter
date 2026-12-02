# playwright-presenter

[![lint](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml)
[![test](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/playwright-presenter)](https://www.npmjs.com/package/playwright-presenter)
[![license](https://img.shields.io/npm/l/playwright-presenter)](https://github.com/vitalets/playwright-presenter/blob/main/LICENSE)

Agent skill and Playwright library for recording polished demo videos of web apps.

**Example prompt:**

```text
/playwright-presenter make a video of creating todo items.
```

**Generated video:**

https://github.com/user-attachments/assets/ffe7abfd-2a7a-4f5d-ac77-3ad1ec57a13d

## Use cases

- ✅ **Bug reports**: record the steps to reproduce a bug.
- ✅ **PR evidence**: show that your change works.
- ✅ **Release notes**: a short clip demonstrating a new feature.
- ✅ **Stakeholder demos**: share progress with your team and clients.
- ✅ **Docs and tutorials**: step-by-step guides for users.

## Skill

Install the `playwright-presenter` skill to your project:

```bash
npx skills add vitalets/playwright-presenter --skill playwright-presenter
```

Prompt:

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
| Video size   | 1280×720                                                                                                                   |
| Size limit   | None. Give it in MB to fit an attachment limit.                                                                            |
| Video format | MP4 (`webm` also supported)                                                                                                |
| Attempts     | 3                                                                                                                          |

Example prompt with inputs:

```text
/playwright-presenter record creating todo items.
- app: http://localhost:3000
- screen: 1920×1080
- max size 10 MB
- save to docs/videos
```

### Output

Each run writes its artifacts to the output dir:

```text
recordings/2026-12-01/recording-1/
├── video.mp4     # the final video
├── plan.md       # the steps the video shows
├── scenario.js   # the Playwright script that recorded the video
└── setup.js      # data setup before recording (optional)
```

### Video trimming

The skill automatically cuts the pauses left by the agent thinking between steps and converts the video to MP4.
When the scenario opens new tabs, each tab is recorded to its own file, and they are joined into one video.
This requires a full `ffmpeg` on `PATH`; without it, the video stays
untrimmed WebM.

## Library

Visual helpers API for your Playwright scripts.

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

The presenter shows visuals only on pages that record a video, so the same spec also runs fast as a normal test. To
always show them, pass `{ enabled: true }`; other [options](#options) go there too.

## API

### `new Presenter(context, options?)`

Creates a presenter for the pages of the browser context, including the ones opened later (e.g. a link that opens a
new tab), and shows a pointer on each. Helpers act on the page of their locator. On a page opened from another one,
the pointer starts where it was on that page, e.g. on the clicked link. See [options](#options).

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

### `configure(options)`

Changes [options](#options) after creation. When using playwright-cli, it's the only way to set options: the bundle
creates the presenter, and `run-code --filename` can't pass it arguments.

### `options`

The current [options](#options) with defaults applied, read-only. Handy to reuse `timeout` as Playwright's default:
`page.setDefaultTimeout(presenter.options.timeout)`.

### `dispose()`

Removes the pointers and overlays, and stops following new pages.

### Matching

Helpers wait up to `timeout` for a visible match and ignore hidden ones. `highlight` accepts several matches;
`click`, `hover` and `fill` need exactly one.

## Options

| Option         | Default                     | Description                                                                                                                                                      |
| -------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colors`       | yellow highlight, red error | `{ highlight?: { caption, fill }, error?: { caption, fill }, ripple? }`                                                                                          |
| `font`         | system sans-serif           | Fallback caption font, used after the page's own font.                                                                                                           |
| `moveMs`       | `800`                       | Pointer move duration.                                                                                                                                           |
| `fadeMs`       | `450`                       | Fade in/out duration.                                                                                                                                            |
| `timeout`      | `20000`                     | How long helpers wait for a visible match.                                                                                                                       |
| `startPauseMs` | `500`                       | Pause before the first helper on a page, so viewers see the page first.                                                                                          |
| `enabled`      | `'auto'`                    | `'auto'`: visuals on pages that record a video (`page.video()`). `false`: helpers only perform the actions. `true`: always, e.g. with `page.screencast.start()`. |

## How it works

Everything is drawn with [`page.screencast.showOverlay`](https://playwright.dev/docs/api/class-screencast), which
Playwright renders above the page for its video recorder. The page's DOM, its accessibility snapshot and its event
handlers are untouched: no elements are injected into the app, and nothing changes what the test sees. (Playwright
itself adds one `<x-pw-glass>` host element to the document when the first overlay is shown, and its overlays also
appear in `page.screenshot()`.)

The pointer, the selection's drag and the caption fades are CSS animations inside the overlays. When a highlight
needs scrolling, the page scrolls with the same easing in the same moment, so the selection stays on its target.
Actions (`click`, `hover`, `fill`) are real Playwright actions, performed after the pointer arrives.

## Motivation

Playwright's built-in [`page.screencast.showActions()`](https://playwright.dev/docs/api/class-screencast)
(`video-show-actions` in playwright-cli) shows an arrow cursor and the locator of each action. That helps with
debugging, but means little to viewers and has no captions. playwright-presenter adds a pointer and captions made for
viewers, on top of Playwright's own recording and without touching the page.

## License

[MIT](LICENSE)
