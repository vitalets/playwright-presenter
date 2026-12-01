# playwright-presenter

Agent skill and Playwright library for recording polished demo videos of web apps.

Ask your agent:

```text
/playwright-presenter make a video of adding and filtering todo items.
```

<!-- TODO: add a short GIF or WebM of a recording here. -->

## Use cases

- ✅ **PR evidence**: show that a change works.
- ✅ **Bug reports**: record the steps to reproduce a bug.
- ✅ **Release notes**: a short clip demonstrating a new feature.
- ✅ **Stakeholder demos**: share progress with your team and clients.
- ✅ **Docs and tutorials**: step-by-step guides for users.

## Skill

Install:

```bash
npx skills add vitalets/playwright-presenter --skill playwright-presenter
```

Prompt:

```text
/playwright-presenter <describe what to show>
```

### Skill inputs

Everything except the request is optional; the agent infers the rest from your project.

| Input        | Default                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| What to show | Your request: a feature, user flow or bug. The agent inspects the app code to find the pages, navigation and data to show.     |
| App URL      | Detected automatically from the project; the agent starts the app if it isn't running.                                          |
| Auth         | Storage state file, test credentials, or found in the project.                                                                  |
| Output dir   | `recordings/<date>/recording-<N>/`                                                                                              |
| Video size   | 1280×720                                                                                                                        |
| Size limit   | None. Give it in MB to fit an attachment limit.                                                                                 |
| Video format | MP4 (`webm` also supported)                                                                                                     |
| Attempts     | 3                                                                                                                               |

Example with inputs:

```text
/playwright-presenter record adding and filtering todos at http://localhost:3000, 1920×1080, under 10 MB, save to docs/videos
```

### Video trimming

The skill automatically cuts the pauses left by the agent thinking between steps and converts the video to MP4.
This requires a full `ffmpeg` on `PATH`; without it, the video stays
untrimmed WebM.

## Library

### Install

```bash
npm i -D playwright-presenter
```

Requires Playwright 1.59 or later (`page.screencast.showOverlay`) and Node 20 or later. Playwright is a peer
dependency that isn't installed for you: use the `playwright` or `@playwright/test` package your project already has.

### Trim recordings

Run `node <skill-dir>/scripts/trim-video.mjs demo.webm`, where `<skill-dir>` is the installed skill directory
or `skills/playwright-presenter` in this repository. It cuts still stretches longer than 3 seconds to 3 seconds
and shortens a still start to 1.5 seconds. By default, it writes an H.264 `demo.mp4` and deletes `demo.webm`.
Add `--max-mb <MB>` to fit an attachment limit or `--format webm` to overwrite the WebM in place. The script
requires a full `ffmpeg` installation on `PATH` since Playwright's bundled build lacks the required filters and encoders.

## Quick starts

### Library

```ts
import { chromium } from 'playwright';
import { createPresenter } from 'playwright-presenter';

const browser = await chromium.launch();
const page = await browser.newPage();
await page.screencast.start({ path: 'demo.webm' });
await page.goto('https://example.com/invoices');

const presenter = await createPresenter(page);
await presenter.showPage('Invoices overview page');
await presenter.highlight(page.getByRole('table'), '3 invoices pending');
await presenter.click(page.getByRole('button', { name: 'Approve' }));
await presenter.dispose();

await page.screencast.stop();
await browser.close();
```

### Playwright Test fixture

```ts
import { test as base, mergeTests } from '@playwright/test';
import { presenterTest } from 'playwright-presenter/test';

export const test = mergeTests(base, presenterTest);

test.use({ video: 'on' });

test('approve an invoice', async ({ page, presenter }) => {
  await page.goto('/invoices');
  await presenter.showPage('Invoices overview page');
  await presenter.highlight(page.getByRole('table'), 'Pending approvals');
  await presenter.click(page.getByRole('button', { name: 'Approve' }));
});
```

The fixture is enabled only when the test records a video (`presenterOptions.enabled` defaults to
`'when-recording'`, which follows the `video` option including `retain-on-failure` and `on-first-retry`). When
disabled, the helpers only perform the real actions, so the same spec runs fast as a normal test. Override it with
`test.use({ presenterOptions: { enabled: true } })`, or set any other [option](#options) there.

### playwright-cli

`presenter.js` is a single function expression that installs `page.presenter`. Load it once per page, after
`goto` and before `video-start`:

```bash
playwright-cli open
playwright-cli goto https://example.com/invoices
playwright-cli run-code --filename "$(node -p "require.resolve('playwright-presenter/presenter.js')")"
playwright-cli video-start demo.webm
playwright-cli run-code "async page => {
  await page.presenter.showPage('Invoices overview page');
  await page.presenter.highlight(page.getByRole('table'), '3 invoices pending');
  await page.presenter.click(page.getByRole('button', { name: 'Approve' }), 'Approve the first invoice');
}"
playwright-cli video-stop
```

`page.presenter` survives navigations; a new page or tab needs its own load. Loading it again replaces the old
presenter.

### Playwright MCP

Call `browser_run_code_unsafe` with `{ "filename": "<path>/presenter.js" }`, then call the helpers with
`{ "code": "async (page) => { await page.presenter.showPage(); }" }`.

## API

```ts
createPresenter(page: Page, options?: PresenterOptions): Promise<Presenter>
```

Creates the presenter and shows the pointer at the centre of the viewport. Nothing is attached to `page`; two pages
get two independent presenters. Every method returns a short message (`run-code` prints it).

| Method                                   | What it does                                                                                                                                                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `showPage(caption?)`                     | Drag-selects the page's main heading and shows the caption (e.g. `'Invoices overview page'`), so viewers know which page they are on.                                                                                      |
| `highlight(locator, caption?, options?)` | Drags one selection over the area of all visible matches, scrolling along when needed (and keeping clear of sticky headers), then shows the caption above it, inside it or next to it. Returns `Highlighted N element(s).` |
| `click(locator, caption?)`               | Moves the pointer there, clicks, and shows a ripple. With a caption, the pointer rests there and the caption shows next to the element (no selection) and fades before the click.                                          |
| `hover(locator, caption?)`               | Moves the pointer there and hovers, showing the caption first, if any. The pointer stays there.                                                                                                                            |
| `fill(locator, text, caption?)`          | Moves the pointer there, shows the caption, if any, and fills the text.                                                                                                                                                    |
| `configure(options)`                     | Changes options after creation (run-code can't pass arguments to the file).                                                                                                                                                |
| `dispose()`                              | Removes the pointer and any pending overlays and timers.                                                                                                                                                                   |

`HighlightOptions`:

- `issue: boolean`: paints the selection and caption red, for an element that shows a wrong value. Default
  `false`. (`tone: 'error'` still works, but is deprecated.)
- `box: boolean`: select the element's full box even when it has no visible box of its own. By default a single
  such element (e.g. a full-width paragraph) is selected only where its contents are. Several matched elements are
  always selected whole.

Matching rules: helpers wait up to `timeout` for a visible match and ignore hidden ones (e.g. a mobile copy of a
menu). `highlight` takes any number of visible matches; `click`, `hover` and `fill` need exactly one. Errors name the
method and the locator, and say how many hidden matches there were:

```
highlight: no visible element matches getByRole('button', { name: 'Delete' }) after 20s (2 hidden matches)
click: the locator must match exactly 1 visible element, it matches 2 (getByRole('button', { name: 'Delete' }))
```

## Options

| Option         | Default                                                                                                                   | Description                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `colors`       | highlight `#facc15` / `rgba(250, 204, 21, .38)`, error `#f87171` / `rgba(248, 113, 113, .38)`, ripple = highlight caption | `{ highlight?: { caption, fill }, error?: { caption, fill }, ripple? }`     |
| `font`         | `system-ui, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif`                                                          | Caption font stack, used after the page's own body font.                    |
| `moveMs`       | `800`                                                                                                                     | Pointer move duration.                                                      |
| `fadeMs`       | `450`                                                                                                                     | Fade in/out duration.                                                       |
| `timeout`      | `20000`                                                                                                                   | How long helpers wait for a visible match.                                  |
| `startPauseMs` | `500`                                                                                                                     | Pause before the first helper call, so viewers see the page first.          |
| `enabled`      | `true` (fixture: `'when-recording'`)                                                                                      | When `false`, helpers only perform the real actions and skip visuals/waits. |

## How it works

Everything is drawn with [`page.screencast.showOverlay`](https://playwright.dev/docs/api/class-screencast), which
Playwright renders above the page for its video recorder. The page's DOM, its accessibility snapshot and its event
handlers are untouched: no elements are injected into the app, and nothing changes what the test sees. (Playwright
itself adds one `<x-pw-glass>` host element to the document when the first overlay is shown, and its overlays also
appear in `page.screenshot()`.)

The pointer, the selection's drag and the caption fades are CSS animations inside the overlays. When a highlight
needs scrolling, the page scrolls with the same easing in the same moment, so the selection stays on its target.
Actions (`click`, `hover`, `fill`) are real Playwright actions, performed after the pointer arrives.

## Limitations

- **Playwright 1.59 or later**, for `page.screencast` overlays.
- **Top layer:** overlays were visible over a modal `<dialog>` (`showModal()`) in Chromium, Firefox and WebKit
  (Playwright 1.65). Other top-layer content may differ; if something covers the overlays, highlight before opening
  it or after closing it.
- **Browsers:** the test suite runs in Chromium only for now.
- **New pages** (popups, tabs) need their own presenter, or their own load of `presenter.js`.
- **Fonts:** captions use the page's body font, then a system sans-serif. A bare Linux machine without any fonts
  shows a fallback serif; install `fonts-liberation` there.
- **Overlay visibility:** `page.screencast.hideOverlays()` hides the presenter as well.

## Comparison

Playwright's own `showActions` (`video-show-actions` in playwright-cli) marks each action with an arrow and a title
naming the locator: precise for debugging, but it shows code to viewers and has no captions. Cursor libraries that
inject a DOM element into the page change the page under test and show up in snapshots. Post-processing tools
produce polished videos, but they own the recording pipeline instead of layering on `video-start` or Playwright Test's
`video` option. playwright-presenter sits in between: a viewer-friendly pointer and captions, drawn outside the DOM,
on top of Playwright's own recorder.

## License

[MIT](LICENSE)
