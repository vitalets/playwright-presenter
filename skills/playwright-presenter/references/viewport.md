# Viewport

The goal: a video without incidental scrolls, i.e. scrolls the plan doesn't ask for, often a few pixels to bring a
target or the cursor fully into view. Pick the size that avoids them, and among sizes that do, prefer a standard
aspect ratio and the smallest size, so the video has neither odd proportions nor empty space.

## Classes

| Class   | Preset (CSS px) | Widths    | Aspect ratios (width:height) |
| ------- | --------------- | --------- | ---------------------------- |
| Mobile  | 390×694         | below 600 | 9:16, 9:19.5, 2:3            |
| Tablet  | 768×1024        | 600–1023  | 3:4, 1:1, 4:3                |
| Desktop | 1280×720        | 1024 up   | 16:9, 16:10, 3:2, 4:3        |

A width's class gives its standard heights: the width divided by each of the class's ratios, rounded up to an even
number. For width 1280: 720, 800, 854, 960.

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

## Steps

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
7. Rehearse the chosen size (step 3, point 9, in SKILL.md).

## Examples

- No viewport given, actions need 650 px: 1280×720 (16:9) stays, the smallest desktop height.
- No viewport given, actions need 780 px: 1280×800 (16:10).
- No viewport given, actions need 724 px: 1280×800 leaves 10% empty space, so 1280×800. Needing 860 px: 960 leaves
  12%, so 1280×960 (4:3).
- Width 960, actions need 700 px: 960×720 (4:3), lower than the starting 960×1280.
- Width 960, actions need 1000 px: 1280 leaves 28% empty space, so 960×1000.
- `mobile`, actions need 650 px: 390×694 (9:16) stays. Needing 800 px: 390×846 (9:19.5).
- `9:16`, no width: 390×694. Actions need 900 px: 506×900, still about 9:16.
- Desktop, a target at 2400 px and the rest within 700 px: 1280×720, the target scrolls into view.
