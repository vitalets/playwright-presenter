/** Highlights: a drag selection over the area of the elements, scrolling along when needed, then a caption. */

import type { Locator } from 'playwright-core';
import { CAPTION_ROOM, holdTime, showCaption } from './caption.js';
import { cursorHtml, moveTo, showPointer } from './pointer.js';
import type { PresenterPage } from './presenter-page.js';
import { END_GAP, isPositionFixed, scrollAlongInPage, scrollToArea } from './scrolling.js';
import type { Box, Palette } from './types.js';
import { disposeOverlay } from './utils.js';

export type HighlightOptions = {
  /** `'error'` paints selection and caption red, for an element showing a wrong value. Default `'normal'`. */
  style?: 'normal' | 'error';
  /**
   * Select the element's full box even when it has no visible box of its own. By default a single such element (e.g.
   * a full-width paragraph) is selected only where its contents are. Several matched elements are always selected
   * whole.
   */
  box?: boolean;
};

/** Gap kept around dragged areas, so the selection doesn't touch their content. */
export const DRAG_GAP = 8;

/** Union of the boxes plus the gap, in viewport coordinates. */
export function areaOf(boxes: readonly Box[], gap = DRAG_GAP): Box {
  if (!boxes.length) throw new Error('areaOf: no boxes');
  const left = Math.min(...boxes.map((b) => b.x)) - gap;
  const top = Math.min(...boxes.map((b) => b.y)) - gap;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + gap;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + gap;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Duration of a drag selection over the area: longer for larger areas, within bounds. */
export function dragDuration(area: Box): number {
  return Math.round(Math.min(1800, Math.max(700, 500 + Math.hypot(area.width, area.height))));
}

export type DragContext = {
  /** The area to select, in viewport coordinates at the start of the drag. */
  area: Box;
  /** `scrollY` at the start of the drag. */
  scroll0: number;
  /** Largest possible `scrollY`. */
  maxScroll: number;
  /** Viewport height. */
  height: number;
  /** Height of fixed or sticky headers at the top. */
  inset: number;
};

export type DragState = {
  /** Pointer position, in viewport coordinates. */
  x: number;
  y: number;
  /** Top edge of the visible part of the selection, in viewport coordinates. */
  top: number;
  /** `scrollY` of the page. */
  scroll: number;
};

/**
 * Position at time t (0..1) of a drag selection: the pointer eases out to the bottom right corner, and the page
 * scrolls just enough to keep it END_GAP above the bottom of the screen. Content scrolled under the header hides the
 * selection there. `scrollAlongInPage` in `scrolling.ts` repeats the formula for `scroll`, because functions passed
 * to `page.evaluate` can't reference this module.
 */
export function dragState(t: number, { area, scroll0, maxScroll, height, inset }: DragContext): DragState {
  const eased = 1 - (1 - t) ** 3;
  const yInPage = scroll0 + area.y + area.height * eased;
  const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - height + END_GAP));
  const y = yInPage - scroll;
  const top = Math.max(area.y - (scroll - scroll0), inset);
  return { x: area.x + area.width * eased, y, top, scroll };
}

/**
 * The drag selection: the rectangle grows from the area's top left corner with the pointer, following the
 * precomputed states, then fades out after `fadeDelay` ms. The overlay also holds the pointer during the drag.
 */
export function dragHtml(
  id: string,
  area: Box,
  steps: readonly (readonly [number, DragState])[],
  ms: number,
  fadeDelay: number,
  fadeMs: number,
  palette: Palette,
): string {
  const last = steps.at(-1);
  if (!last) throw new Error('dragHtml needs at least one animation step');
  const end = last[1];
  const frames = (css: (st: DragState) => string) =>
    steps.map(([t, st]) => `${(t * 100).toFixed(2)}% { ${css(st)} }`).join(' ');
  return (
    `<style>@keyframes ${id}-rect { ${frames((st) => `top:${st.top}px; width:${st.x - area.x}px; height:${Math.max(0, st.y - st.top)}px;`)} }` +
    `@keyframes ${id}-hand { ${frames((st) => `transform:translate(${st.x - end.x}px, ${st.y - end.y}px);`)} }` +
    `@keyframes ${id}-out { to { opacity: 0; } }</style>` +
    `<div style="position:absolute; left:${area.x}px; background:${palette.fill}; border-radius:4px; animation:${id}-rect ${ms}ms linear both, ${id}-out ${fadeMs}ms ${fadeDelay}ms both"></div>` +
    cursorHtml(end.x, end.y, `animation:${id}-hand ${ms}ms linear both;`)
  );
}

/**
 * Runs in the page. An element draws its own box when viewers can see its rectangle: a control the browser draws,
 * a background that differs from what's behind it, a visible border, a shadow or an outline. Otherwise only its
 * contents are visible, and their area (a Range around them: the rendered text lines and inline elements) is used,
 * so e.g. a short text in a full-width paragraph isn't selected across the row.
 */
function visibleArea(el: Element): Box | null {
  const toBox = (r: DOMRect) =>
    r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
  const elementBox = toBox(el.getBoundingClientRect());
  const transparent = (color: string) => color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color);
  // The background behind the element: the nearest ancestor's that isn't transparent, white by default.
  const behind = () => {
    for (let a = el.parentElement; a; a = a.parentElement) {
      const bg = getComputedStyle(a).backgroundColor;
      if (!transparent(bg)) return bg;
    }
    return 'rgb(255, 255, 255)';
  };
  const style = getComputedStyle(el);
  const drawn = /^(input|textarea|select|button|img|svg|video|canvas|iframe)$/i.test(el.tagName);
  const background =
    style.backgroundImage !== 'none' || (!transparent(style.backgroundColor) && style.backgroundColor !== behind());
  const border = (['Top', 'Right', 'Bottom', 'Left'] as const).some(
    (side) =>
      parseFloat(style[`border${side}Width`]) > 0 &&
      !['none', 'hidden'].includes(style[`border${side}Style`]) &&
      !transparent(style[`border${side}Color`]),
  );
  const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  if (drawn || background || border || outline || style.boxShadow !== 'none') return elementBox;
  const range = document.createRange();
  range.selectNodeContents(el);
  return toBox(range.getBoundingClientRect()) ?? elementBox;
}

/**
 * The areas to select, in viewport coordinates. A single element is selected only where its contents are when it
 * draws no box of its own (unless `box`), so e.g. a short text in a full-width paragraph isn't selected across the
 * row. Several elements are always selected whole: the union of their narrowed areas would be a misleading strip
 * (e.g. down the titles of a list of cards), and selecting too much is better than too little.
 */
async function boxesOf(visible: Locator, box: boolean): Promise<Box[]> {
  const elements = await visible.all();
  const whole = box || elements.length > 1;
  const boxes: Box[] = [];
  for (const el of elements) {
    const elBox = whole ? await el.boundingBox() : await el.evaluate(visibleArea).catch(() => el.boundingBox());
    if (elBox) boxes.push(elBox);
  }
  return boxes;
}

/**
 * Moves the pointer to the top left corner of the area and drags a selection to its bottom right corner, with ease-out
 * timing. When the area ends below the screen, the page scrolls along as the pointer reaches the bottom, like a real
 * drag selection, unless the area is `positionFixed`: scrolling the window doesn't move it. The selection stays until
 * `fadeOutAfter` ms after the drag, then fades out. Returns the visible part of the selection, in viewport
 * coordinates.
 */
async function dragSelect(
  presenterPage: PresenterPage,
  area: Box,
  fadeOutAfter: number,
  colors: Palette,
  positionFixed: boolean,
): Promise<Box> {
  const { cursor, options, page } = presenterPage;
  await moveTo(presenterPage, area.x, area.y);
  await presenterPage.wait(150);
  const { height } = await presenterPage.viewport();
  const inset = await presenterPage.topInset();
  const { scroll0, maxScroll } = await page.evaluate((positionFixed) => {
    const scroll0 = window.scrollY;
    return { scroll0, maxScroll: positionFixed ? scroll0 : document.documentElement.scrollHeight - innerHeight };
  }, positionFixed);
  const ms = dragDuration(area);
  const context = { area, scroll0, maxScroll, height, inset };
  // The overlay animation is precomputed from dragState (overlays are fixed on screen and can't follow the page),
  // while the page scrolls with the same formula in its own animation loop, started at the same moment.
  const steps = Array.from({ length: 61 }, (_, i) => [i / 60, dragState(i / 60, context)] as [number, DragState]);
  const end = dragState(1, context);
  const fadeDelay = ms + Math.max(0, fadeOutAfter - options.fadeMs);
  const drag = presenterPage.show(
    dragHtml(presenterPage.nextId('drag'), area, steps, ms, fadeDelay, options.fadeMs, colors),
  );
  const scrolling =
    end.scroll > scroll0
      ? page.evaluate(scrollAlongInPage, {
          scroll0,
          maxScroll,
          ms,
          areaY: area.y,
          areaHeight: area.height,
          height,
          endGap: END_GAP,
        })
      : presenterPage.wait(ms);
  const overlay = await drag;
  await disposeOverlay(cursor.overlay);
  await scrolling;
  cursor.overlay = await presenterPage.show(cursorHtml(end.x, end.y));
  Object.assign(cursor, { x: end.x, y: end.y });
  // The drag overlay also holds the pointer during the drag, which the static one above now replaces.
  presenterPage.removeAfter(overlay, fadeDelay - ms + options.fadeMs + 50);
  return { x: area.x, y: end.top, width: area.width, height: end.y - end.top };
}

/**
 * Scrolls the boxes into view (unless they're `positionFixed`, see `scrollToArea`), drag-selects their area and shows
 * the caption, if any. Returns how long the caption stays on screen; it doesn't wait for that.
 */
export async function selectBoxes(
  presenterPage: PresenterPage,
  boxes: Box[],
  caption: string | undefined,
  colors: Palette,
  positionFixed: boolean,
) {
  const area = await scrollToArea(presenterPage, areaOf(boxes), caption ? CAPTION_ROOM : 0, positionFixed);
  const holdMs = holdTime(caption);
  const selected = await dragSelect(presenterPage, area, holdMs, colors, positionFixed);
  if (caption) await showCaption(presenterPage, caption, [selected], colors, holdMs);
  return holdMs;
}

/** Highlights the visible matches of `locator`. */
export async function highlight(
  presenterPage: PresenterPage,
  locator: Locator,
  visible: Locator,
  caption?: string,
  { style = 'normal', box = false }: HighlightOptions = {},
): Promise<string> {
  await showPointer(presenterPage);
  await presenterPage.pauseAtStart();
  const boxes = await boxesOf(visible, box);
  if (!boxes.length) throw new Error(`highlight: no visible element matches ${locator.toString()}`);
  const { options } = presenterPage;
  const colors = style === 'error' ? options.error : options.highlight;
  const holdMs = await selectBoxes(presenterPage, boxes, caption, colors, await isPositionFixed(visible));
  await presenterPage.wait(holdMs + 500);
  return `Highlighted ${boxes.length} element(s).`;
}
