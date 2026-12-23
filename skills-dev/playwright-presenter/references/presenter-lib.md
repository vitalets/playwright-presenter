# Presenter library API

With playwright-cli, `scripts/presenter-lib.js` installs `page.presenter` on every page in the context.
In standalone scripts use `new Presenter(context)`. Playwright's screencast overlays (1.59+) show the
pointer, highlights, captions and click ripples in the video only. DOM snapshots and screenshots omit them.

- [Scenario files and checks](#scenario-files-and-checks), [scenario measurements](#scenario-measurements)
- [Page headings](#page-headings), [highlights](#highlights)
- [Clicks and dialogs](#clicks-and-dialogs), [hover](#hover), [fill](#fill)
- [Matching](#matching), [options](#options), [setOptions](#setoptions), [getOptions](#getoptions), [dispose](#dispose)

## Scenario measurements

A successful scenario returns `{ steps, viewport, actions }`. `steps` lists the passed steps with their action
messages. `viewport` is the active page's CSS size, or `null` without a configured viewport. `actions` contains
only this scenario's measured presenter calls across all tabs. Run one scenario at a time per presenter.

Each entry has a `method`, optional `caption` and these measurements in CSS pixels:

- `container` is the visible rectangle in browser viewport coordinates before the action. Its `id` identifies
  the scroller in this rehearsal. Its `kind` is `viewport`, `element`, `frame` or `fixed`. It includes
  `scrollLeft`, `scrollTop`, `scrollHeight`, `maxScrollTop` and the clipped or covered `insetLeft` and `insetTop`.
- `area` covers the target and cursor in the container's unscrolled content coordinates. Both rectangles
  use `x`, `y`, `width` and `height`. The presenter positions captions separately.
- `scrollX` and `scrollY` give the signed net movement during the action. `scrollDuringHighlight` marks
  scrolling that follows the drag and must stay in the highlight.

Actions that replace the document or change its URL report zero scroll. Skipped actions and actions
without measurable targets are omitted.

## Scenario files and checks

### `scenario(body)`

Runs a scenario as numbered steps, so a failure says which step broke. `body` gets a `step(title, action, check?)`
function that runs the action, then the check that waits for what the step should show. `step` passes what the
action returned (e.g. a tab it opened) to the check, and returns it.

Write `scenario.js` as a single function expression for `run-code --filename` that returns the scenario result.
With a block body, use `return page.presenter.scenario(...)`. Give steps plain titles and
use the same verified actions and checks as in exploration. Start with a two-line comment listing only
the preceding CLI command names in order. Include `state-load` when used and `run-code (setup.js)` before
the helpers when needed. Omit values, video commands and the scenario invocation.

<!-- biome-ignore format: run-code requires a function expression without a trailing semicolon. -->
```js
// Before the scenario, run the following playwright-cli commands:
// open, resize, state-load, goto, run-code (presenter helpers).
async (page) =>
  page.presenter.scenario(async (step) => {
    const counter = page.getByRole('status').filter({ visible: true });

    await step(
      'Show the Todos page',
      () => page.presenter.highlightPageHeading('Todos page'),
      () => counter.filter({ hasText: /^3 items$/ }).waitFor(),
    );
    await step('Highlight the counter', () => page.presenter.highlight(counter, '3 todos in the list'));
  })
```

Code outside the steps runs before the first one, so keep it to locators, which do nothing until used, and
`setOptions`. Omit the trailing semicolon after the function expression because `run-code` rejects it.

A failed step reports its number and title, the failed action or check, and the steps that passed before it, e.g.
`Step 2 (Keep only active todos), check: Timeout 30000ms exceeded.`

Checks only read the page. Wait for expected content, compare exact values or counts and throw an `Error`
with expected and actual results on mismatch. Playwright Test's `expect` is unavailable in `run-code`.
Use `waitFor()` on visible matches before taking a snapshot or deciding content is missing. Avoid a bare
`.first()` that might select a hidden copy. Keep the default 30 s timeout and extend only the specific wait
in a slow step's check.

## `new Presenter(context, options?)`

Creates a presenter for the pages of the browser context, including the ones opened later (e.g. a link that opens a
new tab), and shows a pointer on each. Helpers act on the page of their locator. On a page opened from another one,
the pointer starts where it was on that page.

```ts
const presenter = new Presenter(context, { cursorSize: 48 });
```

## Page headings

### `highlightPageHeading(caption, page?)`

Highlights the page's main heading with a caption, e.g. `'Todos page'`, so viewers know which page they are on. A
shortcut for the call made on every page: it finds the heading itself (the only visible `h1`, or else the only
visible `h2`, e.g. a dialog's heading rather than the page's behind it). Several headings at that level are section
headings, and deeper ones (`h3`–`h6`) label sections or cards, so then the page has none. Without `page`, it's the
active page: the one opened last or the one the last helper acted on, whichever came later. Returns
`No heading found.` when the page has none.

## Highlights

### `highlight(locator, caption, options?)`

Both highlight methods require a non-blank caption. This method drags one selection over the area of every visible
match, then shows the caption while the page stays still. When the matches don't fit on screen, it scrolls along
and stops a gap above the bottom. The caption goes inside the selection when there's enough room around it,
otherwise outside it wherever there's room. Options:

- `style: 'normal' | 'error'`: `'error'` paints the selection and caption red, for an element that shows a wrong
  value. Default `'normal'` (yellow).
- `area: 'auto' | 'text' | 'box'`: what to select of each element. Default `'auto'`: a single element that draws no
  box of its own (no background, shadow, or left or right border, e.g. a paragraph or an underlined title) only where
  its text is, otherwise the whole element; several matches always whole. `'text'` selects only the text, even of an
  element with a border or background (e.g. a card). `'box'` selects the whole element, even one that draws no box.

## Clicks and dialogs

### `click(locator, caption?, { dialog? })`

Moves the pointer to the element and clicks with a ripple, so viewers see where the click happens. With a caption,
it rests the pointer on the element and shows the caption next to it, without a selection, then clicks.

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

`files` is an absolute path or an array of them. `beforeunload` has no message: browsers show their own. The click
fails when it opens no such dialog within 5 s, or the real one has another type or message; a JS dialog is dismissed
then.

```ts
await presenter.click(page.getByRole('button', { name: 'Import' }), 'Import todos', {
  dialog: { type: 'upload', files: '/path/to/todos.txt' },
});
await presenter.click(page.getByRole('button', { name: 'Delete all' }), undefined, {
  dialog: { type: 'confirm', message: 'Delete all todos?', accept: true },
});
```

While `scenario` or a helper runs, the presenter handles file choosers and dialogs itself, so they don't stop
playwright-cli's `run-code` midway. One that no click declares fails its step: a dialog is dismissed, and the error
shows the declaration to add.

## Hover

### `hover(locator, caption?)`

Moves the pointer to the element, shows the caption like `click`, if any, and hovers, e.g. to open a menu or a
tooltip on screen.

## Fill

### `fill(locator, text, caption?)`

Clicks the field like `click`, clears it, then types the text key by key, so viewers watch it being typed. Without a
recording, it's a plain instant `fill()`, so the test stays fast.

## setOptions

### `setOptions(options)`

Changes [options](#options) after creation. With playwright-cli, it's the only way to set options: the bundle
creates the presenter, and `run-code --filename` can't pass it arguments.

```js
page.presenter.setOptions({ cursorSize: 48, colors: { ripple: '#38bdf8' } });
```

## getOptions

### `getOptions()`

Returns the current [options](#options) with defaults applied.

## dispose

### `dispose()`

Removes the pointers and overlays, and stops following new pages.

## Matching

Helpers wait for a visible match like Playwright's actions do, up to the page's default timeout (see
[`page.setDefaultTimeout()`](https://playwright.dev/docs/api/class-page#page-set-default-timeout)), and ignore hidden
ones (e.g. a mobile copy of a menu). `highlight` accepts any number of matches; `click`, `hover` and `fill` need
exactly one. They throw when the matches are wrong:

- `no visible element matches … (2 hidden matches)`: the element exists but isn't shown. Without a hidden count,
  nothing matched at all.
- `the locator must match exactly 1 visible element, it matches 2`: the locator is too broad for an action.

Locators inside iframes (`page.frameLocator(...)`, `locator.contentFrame()`) work too: the helpers scroll the iframe and
the page around it as needed.

## Options

| Option         | Default                     | Description                                                                                                                                                      |
| -------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colors`       | yellow highlight, red error | `{ highlight?: { caption, fill }, error?: { caption, fill }, ripple? }`                                                                                          |
| `font`         | system sans-serif           | Fallback caption font, used after the page's own font.                                                                                                           |
| `cursorSize`   | `40`                        | Hand pointer size, px.                                                                                                                                           |
| `speed`        | `1`                         | Pace of every animation and pause, captions included: 2 is twice as fast, 0.5 twice as slow. The `*Ms` options are durations at speed 1.                         |
| `moveMs`       | `800`                       | Pointer move duration.                                                                                                                                           |
| `fadeMs`       | `450`                       | Fade in/out duration.                                                                                                                                            |
| `startPauseMs` | `1500`                      | Pause before the first helper on a page, so viewers see the page first.                                                                                          |
| `enabled`      | `'auto'`                    | `'auto'`: visuals on pages that record a video (`page.video()`). `false`: helpers only perform the actions. `true`: always, e.g. with `page.screencast.start()`. |
