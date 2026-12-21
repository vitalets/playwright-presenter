# Viewport

[Start](#starting-viewport) · [Measure](#measure-the-complete-scenario) · [Size](#choose-the-size) ·
[Verify](#verify-the-candidate) · [Scrolls](#rehearse-consecutive-scrolls) · [HiDPI](#high-density) · [Examples](#examples)

## Starting viewport

Start at the desktop preset (1280×720) unless the caller gives a viewport. Keep every dimension and aspect ratio the
caller gives exact, and choose the rest from the actions after exploring.

| Class   | Preset (CSS px) | Widths    | Aspect ratios (width:height) |
| ------- | --------------- | --------- | ---------------------------- |
| Mobile  | 390×694         | below 600 | 9:16, 9:19.5, 2:3            |
| Tablet  | 768×576         | 600–1023  | 4:3, 1:1                     |
| Desktop | 1280×720        | 1024 up   | 16:9, 16:10, 3:2, 4:3        |

For a width-only request, use the first ratio for that width's class. Divide the width by the ratio and
round up to an even height. Apply the same rounding to each ratio for the standard heights.
At width 1280 these are 720, 800, 854 and 960 CSS px.

## Fixed and free dimensions

What the caller gives is fixed: never change it. The rest is free, and the action history decides it.

| Caller gives                                         | Starting viewport                                                                                  | Free                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------ |
| Nothing                                              | Desktop preset                                                                                     | Both                     |
| `mobile`, `tablet` or `desktop`                      | That preset                                                                                        | Both                     |
| Aspect ratio only (e.g. `16:9`, `9:16`)              | Wide ratio: desktop width; 3:4 to 1:1: tablet width; narrower: mobile width. Height from the ratio | Width, keeping the ratio |
| Width only                                           | That width; the first standard height of its class                                                 | Height                   |
| Height only                                          | The preset with the closest height, at the given height                                            | Width                    |
| Width and height, or one of them and an aspect ratio | Exactly that                                                                                       | None                     |

## Measure the complete scenario

Use the recording cursor size. After all planned actions and checks succeed, read `page.presenter.getActions()`.
History accumulates across pages, exploration and separate `run-code` calls until presenter reinstallation.
Use only new entries for the final scenario, isolating them by the history length before the run or a fresh
installation. Only completed measurable actions appear. A snapshot alone cannot establish success.
After fixing a broken script, restore state and replay the whole flow before sizing.

`maxX` and `maxY` estimate the required width and height in CSS pixels, including presenter clearance.
`scrollX` and `scrollY` show net movement of the target's scroller. Preserve intentional scrolling, including
distant targets (e.g. at 2400 px in a 720 px viewport). Take the largest `maxY` of the remaining actions,
including those that did not scroll. Aim to eliminate incidental scrolls and clipping without wasting space.

## Choose the size

1. When the height is free, choose it in this order:
   - The smallest standard height of the width's class that fits the needed height, even when it's lower than the
     starting height.
   - When none fits, or the one that fits leaves much empty space (over about 15% above the needed height), the
     needed height rounded up to an even number.
   - When the needed height is far beyond the class (e.g. a 390 px wide page that needs 1600 px), the scrolling is
     part of the page: keep the starting height.
2. With free width and no fixed ratio, widen by 5% and up to 10% if `maxX` shows clipping or reflow
   reduces scrolling. Recompute any free height using the original class's ratios even across class boundaries.
3. With only an aspect ratio given, scale both dimensions up together when the actions need more room, keeping the
   ratio (within even rounding).

## Verify the candidate

Replay each candidate from the initial state with the selected cursor size. Inspect the new measurements
and restore state between runs. Accept a change only if it removes incidental scrolling or cursor clipping
(or adds neither when shrinking), preserves layout and intended scrolling, and passes the checks.
Reject new clipping or incidental scrolling. Keep the starting size if no candidate qualifies or replay
is unsafe. Save the final CSS size in `plan.md` and use it for `resize` and the recording configuration.

## Rehearse consecutive scrolls

Before recording, rehearse at the final viewport size, including a fixed size. Use `getActions()` to find
consecutive small incidental scrolls in the same direction. If the targets stay in place and fit together in
the same scroller with room for the cursor and captions, add one smooth scroll to the group's final position
before the first affected action. Let it settle. Rehearse again from the initial state and verify that the
targets and overlays are visible, the checks pass, and the affected actions report zero scroll.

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

## Examples

- Width 640, actions need 527 px. Start at 640×480. The next standard height, 640, exceeds 527 by about 21%,
  so choose 640×528 and rehearse it.
- No viewport given, actions need 650 px: 1280×720 (16:9) stays, the smallest desktop height.
- No viewport given, actions need 780 px: 1280×800 (16:10).
- No viewport given, actions need 724 px: 1280×800 leaves 10% empty space, so 1280×800. Needing 860 px: 960 leaves
  12%, so 1280×960 (4:3).
- Width 960, actions need 700 px: the starting 960×720 (4:3) fits.
- Width 960, actions need 1000 px: neither tablet ratio fits, so 960×1000.
- `mobile`, actions need 650 px: 390×694 (9:16) stays. Needing 800 px: 390×846 (9:19.5).
- `9:16`, no width: 390×694. Actions need 900 px: 506×900, still about 9:16.
- Desktop, a target at 2400 px and the rest within 700 px: 1280×720, the target scrolls into view.
