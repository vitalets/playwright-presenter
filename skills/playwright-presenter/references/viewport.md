# Viewport

[Start](#starting-viewport) · [Size](#choose-the-size) · [Scrolling](#scrolling-glossary) ·
[Verify](#verify-the-candidate) · [Combine scrolls](#rehearse-consecutive-scrolls) · [HiDPI](#high-density)

## Starting viewport

Before opening the browser, run `start`. Pass only the caller's preferences. With none, omit all flags.
The result has `nextAction` set to `explore`. Use the returned `viewport` in CSS pixels for exploration.

- `--preset mobile|tablet|desktop`
- `--fixed-width W`, `--fixed-height H`, `--fixed-ratio W:H` (e.g. `9:16`)
- `--orientation horizontal|vertical`

Keep the same preferences for `optimize`. For “record on desktop”, pass only `--preset desktop` to both
commands, even when the starting viewport is 1280×720. The size is fixed only
when the caller supplies both dimensions or one dimension and a ratio. A ratio alone leaves the size free.

For a width-only request of 640 px, use the returned viewport for `resize`. Here `$skill` and `$out`
are the skill and output directories.

```sh
node "$skill/scripts/viewport.mjs" start --fixed-width 640
```

## Choose the size

Run the entire scenario once and pipe its [result](presenter-lib.md#scenario-measurements) directly to
`optimize`. Wait for the pipeline to finish before cleanup. Only a successful scenario returns measurements.

```sh
playwright-cli --raw run-code --filename "$out/scenario.js" |
  node "$skill/scripts/viewport.mjs" optimize --fixed-width 640
```

Follow `nextAction` after each rehearsal.

- `resize` — rehearse at the proposed CSS `viewport` and [verify it](#verify-the-candidate).
- `combine-scrolls` — [apply the returned `scrolls`](#rehearse-consecutive-scrolls) at the measured size.
- `record` — viewport and scroll planning are complete. Individual scrolls may remain.

The helper fits the height automatically within the oriented preset’s widest aspect ratio when height
and ratio are free. It accounts for distant targets and horizontal clipping. If reflow could reduce
incidental scrolling and width and ratio are free, try `optimize --increase-width 5%`, then `10%` if
needed. Both percentages use the starting width. Keep the same preferences and measurements and verify
each candidate before accepting it.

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
candidate qualifies. If the optimizer proposes a size you already rejected, run `optimize --keep-viewport`
on the successful rehearsal at the retained size to plan its scrolls.

## Rehearse consecutive scrolls

Each entry in `scrolls` replaces multiple pre-scrolls with one smooth scroll to an **absolute** `scrollTop`
in the indicated container. Apply it in `scenario.js` and let it settle immediately before `beforeAction`.
Action numbers count measured presenter calls from 1, including headings and calls within the same step.
Match `beforeAction` to the presenter call using its `method` and optional `caption`. Use `container.kind`
to identify the page, frame or scrollable element for that target. The `container.id` identifies the
scroller only within the rehearsal log.

Preserve intentional scrolling and scrolling during a highlight. Rehearse from the original state.
Check that the targets and captions stay visible, all checks pass and each action from
`beforeAction` through `throughAction` reports zero `scrollY`. Run `optimize` again and verify
that `nextAction` is `record`.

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
