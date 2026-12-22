# Viewport

[Start](#starting-viewport) · [Size](#choose-the-size) · [Scrolling](#scrolling-glossary) ·
[Verify](#verify-the-candidate) · [Combine scrolls](#rehearse-consecutive-scrolls) · [HiDPI](#high-density)

## Starting viewport

Before opening the browser, run `start`. Pass only the caller's preferences. With none, omit all flags.
Both commands return `{"viewport":{"width":…,"height":…}}` in CSS pixels.

- `--preset mobile|tablet|desktop`
- `--width W`, `--height H`, `--ratio W:H` (e.g. `9:16`)
- `--orientation horizontal|vertical`

Keep the same flags for `recommend`. Adding a calculated dimension would fix it. The size is fixed only
when the caller supplies both dimensions or one dimension and a ratio. A ratio alone leaves the size free.

For a width-only request of 640 px, use the returned viewport for `resize`. Here `$skill` and `$out`
are the skill and output directories.

```sh
node "$skill/scripts/viewport.mjs" start --width 640
```

## Choose the size

Reinstall the helpers immediately before each rehearsal, including retries. This resets
[action history](presenter-lib.md#getactions) across all tabs. Run the entire scenario once and confirm
every planned action and check succeeded before passing the history to `recommend`.

```sh
playwright-cli run-code --filename "$skill/scripts/presenter-lib.js"
playwright-cli run-code --filename "$out/scenario.js"

# Only after the full rehearsal succeeds, in the same presenter session
playwright-cli --raw run-code 'page => page.presenter.getActions()' |
  node "$skill/scripts/viewport.mjs" recommend --width 640
```

The helper accounts for distant targets and horizontal clipping. If reflow could reduce incidental
scrolling and width is free without a fixed ratio, try `recommend --widen 5`, then `--widen 10` if needed,
with the same preferences and measurements. Verify each candidate before accepting it.

## Scrolling glossary

- **Intentional scroll** demonstrates the feature, such as [loading more items](visuals.md#scroll-intentionally).
- **Necessary scroll** reaches content that cannot reasonably fit in the viewport.
- **Incidental scroll** can be avoided by adjusting the viewport.
- **Pre-scroll** brings a target or selection start into view before an action.
- **Highlight scroll** follows the cursor during a highlight selection.
- **Combined scroll** replaces several consecutive pre-scrolls with one smooth movement.

## Verify the candidate

When replay is safe, rehearse each new size from the scenario starting state with the recording options.
A successful rehearsal of the same script and options at that size counts, including for fixed sizes.
Inspect fresh measurements and restore the original data between runs.

Accept a change only if it removes incidental scrolling or cursor clipping (or adds neither when shrinking),
preserves layout and intentional scrolling, and passes the checks. Reject new clipping or incidental scrolling.
Allow necessary scrolling, such as a highlight scroll through a long list. Keep the starting size if no
candidate qualifies.

## Rehearse consecutive scrolls

For consecutive same-direction pre-scrolls in `getActions()`, check whether the first target would still
be usable at the last action's scroll position. Include room for the cursor and captions. Preserve intentional
scrolling and any scrolling that follows a highlight selection.

When replay is safe and the targets stay in place and fit together in the same scroller, add one smooth
scroll to `scenario.js` before the first affected action. For a stable scroller, the sum of the group's
signed `scrollY` values gives the distance to move. Let the scroll settle before the action starts.

Rehearse again from the scenario starting state. Verify that the targets and overlays are visible,
the checks pass, and the affected actions now report zero scroll.

## High density

Headless Chromium records at 1× only, so a high-density recording runs a visible (headed) browser at 2×. Before each
`open`, write `cli.config.json` to the output dir with the current viewport. Rewrite it when exploration
adjusts the viewport:

```json
{ "browser": { "contextOptions": { "viewport": { "width": 1280, "height": 720 }, "deviceScaleFactor": 2 } } }
```

Then every `open` (exploring and each attempt) is `playwright-cli open --headed --config <output dir>/cli.config.json`,
and `video-start` gets `--size` at twice the viewport dimensions (e.g. `2560x1440` for 1280×720). Pass the
viewport's CSS dimensions to `resize`. The 2× frames come from the screen, so this needs a HiDPI (e.g. Retina)
display: on a 1× display the page fills only the top-left quarter of the video and the rest is gray. After the first
attempt, check a frame of the video (e.g. with `ffmpeg`); if the page fills only a quarter, use a remaining attempt to record without high
density. Respect the attempt limit and report the issue. Mention the config file in the report, next to the other files.
