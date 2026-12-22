/** Highlights: a drag selection over the area of the elements, scrolling along when needed, then a caption. */

import type { Locator } from 'playwright-core';
import { captionRoom, holdTime, measureCaption, showCaption } from './caption.js';
import { cursorHtml, highlightBottomDistance } from './cursor.js';
import { frameOf, frameViewOf } from './frames.js';
import type { PresenterPage } from './presenter-page.js';
import { assertInView, type Scroller, scrollAlong, scrollBounds, scrollerOf, scrollToArea } from './scrolling.js';
import type { Box, Palette } from './types.js';

export type HighlightOptions = {
  /** `'error'` paints selection and caption red, for an element showing a wrong value. Default `'normal'`. */
  style?: 'normal' | 'error';
  /**
   * What to select of each element:
   * - `'auto'` (default): a single element that draws no box of its own (e.g. a full-width paragraph) only where its
   *   contents are, so a short text isn't selected across the row; one that draws a box (background, left or right
   *   border, shadow, control) whole. Several matched elements are always selected whole: the union of their
   *   narrowed areas would be a misleading strip (e.g. down the titles of a list of cards).
   * - `'text'`: only the contents, even when the element draws a box (e.g. a card).
   * - `'box'`: the element's full box, even when it draws none (e.g. a filter bar).
   */
  area?: 'auto' | 'text' | 'box';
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

/** Each 600 CSS pixels of highlight scrolling adds one second at speed 1. */
const HIGHLIGHT_SCROLL_PX_PER_SECOND = 600;

/** Cap the base selection time, then add time for the distance the scroller actually travels. */
export function dragDuration(area: Box, scrollDistance: number): number {
  const base = Math.min(1800, Math.max(700, 500 + Math.hypot(area.width, area.height)));
  return Math.round(base + (scrollDistance * 1000) / HIGHLIGHT_SCROLL_PX_PER_SECOND);
}

/** Accelerate and decelerate over the first and last 15% of a scrolling highlight, cruising in between. */
function scrollingProgress(t: number): number {
  const ramp = 0.15;
  const speed = 1 / (1 - ramp);
  if (t < ramp) return (speed * t * t) / (2 * ramp);
  if (t > 1 - ramp) return 1 - (speed * (1 - t) ** 2) / (2 * ramp);
  return speed * (t - ramp / 2);
}

export type DragContext = {
  /** The area to select, in viewport coordinates at the start of the drag. */
  area: Box;
  /** Scroll position of the scroller at the start of the drag. */
  scroll0: number;
  /** Largest possible scroll position. */
  maxScroll: number;
  /** Lowest fingertip position that leaves room for the hand, in viewport coordinates. */
  lowestTip: number;
  /** Top edge of the scroller's visible content, below fixed or sticky headers. */
  top: number;
};

export type DragState = {
  /** Pointer position, in viewport coordinates. */
  x: number;
  y: number;
  /** Top edge of the visible part of the selection, in viewport coordinates. */
  top: number;
  /** Scroll position of the scroller. */
  scroll: number;
};

/**
 * Position at a fraction of the selection's path (0..1). Scroll just enough to keep the hand in view
 * and clip the selection at the top.
 */
export function dragState(
  progress: number,
  { area, scroll0, maxScroll, lowestTip, top: visibleTop }: DragContext,
): DragState {
  const yInPage = scroll0 + area.y + area.height * progress;
  const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - lowestTip));
  const y = yInPage - scroll;
  const top = Math.max(area.y - (scroll - scroll0), visibleTop);
  return { x: area.x + area.width * progress, y, top, scroll };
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
  cursorSize: number,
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
    cursorHtml(end.x, end.y, cursorSize, `animation:${id}-hand ${ms}ms linear both;`)
  );
}

/**
 * The area to select of one element, in main-frame viewport coordinates. With `'text'`, the area of its contents (a Range around
 * them: the rendered text lines and inline elements). With `'auto'`, the same unless the element draws its own box,
 * i.e. viewers can see its rectangle: a control the browser draws, a background that differs from what's behind it, a
 * visible left or right border, a shadow or an outline; then its whole box. A top or bottom border alone (an
 * underline, a divider) reads as a line, not a box. Falls back to the whole box when the contents have no area (e.g.
 * an image).
 */
async function elementArea(element: Locator, area: 'auto' | 'text'): Promise<Box | null> {
  const view = await frameViewOf(await frameOf(element));
  const box = await element.evaluate((el, area) => {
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
    const drawsBox = () => {
      const style = getComputedStyle(el);
      const drawn = /^(input|textarea|select|button|img|svg|video|canvas|iframe)$/i.test(el.tagName);
      const background =
        style.backgroundImage !== 'none' || (!transparent(style.backgroundColor) && style.backgroundColor !== behind());
      // Only a side border gives the element visible sides: a top or bottom one alone reads as a line (an underline,
      // a divider), not a box.
      const border = (['Left', 'Right'] as const).some(
        (side) =>
          parseFloat(style[`border${side}Width`]) > 0 &&
          !['none', 'hidden'].includes(style[`border${side}Style`]) &&
          !transparent(style[`border${side}Color`]),
      );
      const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      return drawn || background || border || outline || style.boxShadow !== 'none';
    };
    if (area === 'auto' && drawsBox()) return elementBox;
    const range = document.createRange();
    range.selectNodeContents(el);
    return toBox(range.getBoundingClientRect()) ?? elementBox;
  }, area);
  return box && view ? { ...box, x: box.x + view.x, y: box.y + view.y } : box;
}

/** The areas to select, in viewport coordinates, see `HighlightOptions.area`. */
async function boxesOf(visible: Locator, area: NonNullable<HighlightOptions['area']>): Promise<Box[]> {
  const elements = await visible.all();
  const whole = area === 'box' || (area === 'auto' && elements.length > 1);
  const boxes: Box[] = [];
  for (const el of elements) {
    const elBox = whole
      ? await el.boundingBox()
      : await elementArea(el, area === 'text' ? 'text' : 'auto').catch(() => el.boundingBox());
    if (elBox) boxes.push(elBox);
  }
  return boxes;
}

/**
 * Moves the pointer to the top left corner of the area and drags a selection to its bottom right corner.
 * When the area ends below the scroller's visible content, the scroller scrolls along as the pointer reaches
 * the bottom, like a real drag selection. The selection stays until `fadeOutAfter` ms after the drag, then fades out.
 * Returns the visible part of the selection, in viewport coordinates.
 */
async function dragSelect(
  presenterPage: PresenterPage,
  scroller: Scroller,
  area: Box,
  bottomDistance: number,
  onDragScroll: () => void,
  fadeOutAfter: number,
  colors: Palette,
): Promise<Box> {
  const { cursor, options } = presenterPage;
  await cursor.moveTo(area.x, area.y);
  await presenterPage.wait(150);
  const bounds = await scrollBounds(scroller, area);
  const scroll0 = bounds.scrollY;
  const maxScroll = Math.max(scroll0, bounds.maxScroll);
  assertInView(area, bounds, 'highlight: the selection', maxScroll - scroll0, DRAG_GAP + 1);
  const context = { area, scroll0, maxScroll, lowestTip: bounds.bottom - bottomDistance, top: bounds.top };
  const end = dragState(1, context);
  const scrollDistance = end.scroll - scroll0;
  if (scrollDistance > 0) onDragScroll();
  const dragMs = dragDuration(area, scrollDistance);
  const ms = presenterPage.ms(dragMs);
  // The fixed overlay and the page scroller interpolate the same keyframes.
  const steps = Array.from({ length: 61 }, (_, i): [number, DragState] => {
    const t = i / 60;
    const progress = scrollDistance > 0 ? scrollingProgress(t) : 1 - (1 - t) ** 3;
    return [t, dragState(progress, context)];
  });
  const fadeDelay = dragMs + Math.max(0, fadeOutAfter - options.fadeMs);
  const id = presenterPage.nextId('drag');
  const fadeMs = presenterPage.ms(options.fadeMs);
  const drag = presenterPage.show(
    dragHtml(id, area, steps, ms, presenterPage.ms(fadeDelay), fadeMs, colors, options.cursorSize),
  );
  const scrolling =
    scrollDistance > 0
      ? scrollAlong(
          scroller,
          ms,
          steps.map(([, state]) => state.scroll),
        )
      : presenterPage.wait(dragMs);
  const overlay = await drag;
  await cursor.hide();
  await scrolling;
  await cursor.drawAt(end.x, end.y);
  // The drag overlay also holds the pointer during the drag, which the static one above now replaces.
  presenterPage.removeAfter(overlay, fadeDelay - dragMs + options.fadeMs + 50);
  return { x: area.x, y: end.top, width: area.width, height: end.y - end.top };
}

/**
 * Scrolls the boxes into view within their scroller (see `Scroller`), drag-selects their area and shows the caption,
 * if any. Returns how long the caption stays on screen; it doesn't wait for that.
 */
async function selectBoxes(
  presenterPage: PresenterPage,
  scroller: Scroller,
  selection: Box,
  onDragScroll: () => void,
  caption: string | undefined,
  colors: Palette,
) {
  const measured = caption === undefined ? undefined : await measureCaption(presenterPage, caption);
  const bottomDistance = highlightBottomDistance(presenterPage.options.cursorSize);
  const area = await scrollToArea(presenterPage, scroller, selection, captionRoom(measured?.size), bottomDistance);
  const holdMs = holdTime(caption);
  const selected = await dragSelect(presenterPage, scroller, area, bottomDistance, onDragScroll, holdMs, colors);
  if (caption) await showCaption(presenterPage, caption, [selected], colors, holdMs, true, measured);
  return holdMs;
}

/** Highlights the visible matches of `locator`. */
export async function highlight(
  presenterPage: PresenterPage,
  method: 'highlight' | 'highlightPageHeading',
  locator: Locator,
  visible: Locator,
  caption?: string,
  { style = 'normal', area = 'auto' }: HighlightOptions = {},
): Promise<string> {
  await presenterPage.cursor.show();
  await presenterPage.pauseAtStart();
  const boxes = await boxesOf(visible, area);
  if (!boxes.length) throw new Error(`highlight: no visible element matches ${locator.toString()}`);
  const { options } = presenterPage;
  const colors = style === 'error' ? options.error : options.highlight;
  const selection = areaOf(boxes);
  const target = { method, caption, box: selection, cursorSize: options.cursorSize };
  const scroller = await scrollerOf(visible);
  try {
    return await presenterPage.actions.measure(scroller, target, async (onDragScroll) => {
      const holdMs = await selectBoxes(presenterPage, scroller, selection, onDragScroll, caption, colors);
      await presenterPage.wait(holdMs + 500);
      return `Highlighted ${boxes.length} element(s).`;
    });
  } finally {
    await scroller.dispose().catch(() => {});
  }
}
