/** Scrolling elements and areas into view, with as little scrolling as possible, as scrolling is hard to follow. */

import type { JSHandle, Locator } from 'playwright-core';
import { CAPTION_ROOM } from './caption.js';
import type { PresenterPage } from './presenter-page.js';
import type { Box } from './types.js';

/**
 * Room kept between the end of a selection (where the pointer stops) and the bottom of the screen, so the drag
 * doesn't end at the very edge.
 */
export const END_GAP = 72;
/** Space kept between a tall area scrolled in right below the header and the header. */
export const SCROLL_MARGIN = 16;
/** The same for click and hover targets: the hand is drawn below the pointer's tip. */
export const POINTER_MARGIN = 48;

/**
 * What scrolls a target into view: its nearest scrollable container (e.g. a feed that scrolls inside the page), else
 * the page's scrolling element. `null` when the target is inside a `position: fixed` element with no scrollable
 * container in between (e.g. a modal dialog): scrolling the page wouldn't move it.
 */
export type Scroller = JSHandle<Element | null>;

/** The part of the screen where a scroller shows its content, in viewport coordinates, and its scroll position. */
export type ScrollBounds = {
  /** Top edge of the visible content: the scroller's top, or below fixed or sticky headers covering it. */
  top: number;
  /** Bottom edge of the visible content: the scroller's bottom, at most the viewport's. */
  bottom: number;
  /** Height of the viewport below `bottom` (e.g. a toolbar under a scrolling feed). */
  below: number;
  scrollX: number;
  scrollY: number;
  /** Largest possible `scrollY`. */
  maxScroll: number;
};

/** Bounds the area must stay within, so it's fully on screen. */
type Bounds = Pick<ScrollBounds, 'top' | 'bottom'>;

/** The scroller of the locator's first match, see `Scroller`. Dispose of it after use. */
export async function scrollerOf(locator: Locator): Promise<Scroller> {
  return await locator.first().evaluateHandle((el) => {
    for (let a: Element | null = el; a; a = a.parentElement) {
      const style = getComputedStyle(a);
      const root = a === document.documentElement || a === document.body;
      if (a !== el && !root && /^(auto|scroll|overlay)$/.test(style.overflowY) && a.scrollHeight > a.clientHeight)
        return a;
      if (style.position === 'fixed') return null;
    }
    return document.scrollingElement ?? document.documentElement;
  });
}

/**
 * The scroller's bounds and scroll position. Fixed or sticky headers covering its top are found from its topmost
 * element down; the search stops at one at least half the scroller tall: that's an overlay layer (e.g. a modal's
 * backdrop), not a header, and whatever is under it is covered. One with `target`'s center in it (e.g. a sticky header
 * with a button) is the target's own layer and doesn't cover it.
 */
export async function scrollBounds(scroller: Scroller, target?: Box): Promise<ScrollBounds> {
  return await scroller.evaluate((el, target) => {
    let top = 0;
    let bottom = innerHeight;
    let x = innerWidth / 2;
    if (el && el !== document.scrollingElement) {
      const rect = el.getBoundingClientRect();
      top = Math.max(0, rect.top + el.clientTop);
      bottom = Math.min(innerHeight, rect.top + el.clientTop + el.clientHeight);
      x = rect.left + rect.width / 2;
    }
    let inset = top;
    for (const covering of document.elementsFromPoint(x, top + 1)) {
      const { position } = getComputedStyle(covering);
      if (position !== 'fixed' && position !== 'sticky') continue;
      const rect = covering.getBoundingClientRect();
      if (rect.height >= (bottom - top) / 2) break;
      const cx = target ? target.x + target.width / 2 : Number.NaN;
      const cy = target ? target.y + target.height / 2 : Number.NaN;
      const contains = cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom;
      if (!contains) inset = Math.max(inset, rect.bottom);
    }
    return {
      top: inset,
      bottom,
      below: innerHeight - bottom,
      scrollX: el?.scrollLeft ?? 0,
      scrollY: el?.scrollTop ?? 0,
      maxScroll: el ? el.scrollHeight - el.clientHeight : 0,
    };
  }, target);
}

/**
 * Scroll delta that brings the area into view: 0 when it's already visible and ends END_GAP above the bottom (the
 * caption then goes wherever there's room); for an area further down, just enough to show its bottom edge END_GAP
 * above the bottom, which leaves the room above it for the caption; for one above, just enough to show it with room
 * above for the caption. An area too tall for the screen goes right below the top, and the drag scrolls along to its
 * end.
 */
export function scrollDeltaForArea(area: Box, { top, bottom }: Bounds, captionRoom: number): number {
  if (area.y >= top && area.y + area.height <= bottom - END_GAP) return 0;
  if (area.height > bottom - top - captionRoom - END_GAP) return area.y - top - SCROLL_MARGIN;
  if (area.y + area.height > bottom - END_GAP) return area.y + area.height - bottom + END_GAP;
  return area.y - top - captionRoom;
}

/**
 * Scroll delta that brings a click or hover target into view, keeping room for its caption above it and the hand
 * below it. 0 when it's already fully visible.
 */
export function scrollDeltaForBox(box: Box, { top, bottom }: Bounds, captionRoom: number): number {
  if (box.y >= top && box.y + box.height <= bottom) return 0;
  if (box.height > bottom - top - captionRoom - POINTER_MARGIN) return box.y + box.height / 2 - (top + bottom) / 2;
  if (box.y + box.height > bottom) return box.y + box.height - bottom + POINTER_MARGIN;
  return box.y - top - captionRoom;
}

/**
 * Throws unless the box is on screen within the bounds: whole when it fits, otherwise its top. `reach` is how much
 * further the content can still scroll, for a drag that scrolls along to the box's end. `slack` allows for a gap
 * drawn around the element, which may stick out at the edge of the content.
 */
export function assertInView(box: Box, { top, bottom }: Bounds, what: string, reach = 0, slack = 1): void {
  const fits = box.height <= bottom - top;
  const startsInView = box.y >= top - slack && box.y < bottom;
  const endsInView = !fits || box.y + box.height - reach <= bottom + slack;
  if (startsInView && endsInView) return;
  throw new Error(
    `${what} can't be scrolled into view: it spans ${Math.round(box.y)}-${Math.round(box.y + box.height)}px, ` +
      `the visible area ${Math.round(top)}-${Math.round(bottom)}px`,
  );
}

/**
 * Scrolls the scroller along with the drag overlay over `ms`, using the same formula as `dragState` in
 * `highlight.ts` (the function passed to `evaluate` can't import it).
 */
export async function scrollAlong(
  scroller: Scroller,
  args: { scroll0: number; maxScroll: number; ms: number; area: Box; bottom: number },
): Promise<void> {
  await scroller.evaluate(
    (el, { scroll0, maxScroll, ms, area, bottom, endGap }) =>
      new Promise<void>((resolve) => {
        const start = performance.now();
        const frame = (now: number) => {
          const t = Math.max(0, Math.min(1, (now - start) / ms));
          const yInPage = scroll0 + area.y + area.height * (1 - (1 - t) ** 3);
          const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - bottom + endGap));
          el?.scrollTo({ top: scroll, behavior: 'instant' });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
    { ...args, endGap: END_GAP },
  );
}

/** Smoothly scrolls by `delta` and returns how far it actually scrolled. */
async function smoothScrollBy(presenterPage: PresenterPage, scroller: Scroller, delta: number): Promise<number> {
  const before = (await scrollBounds(scroller)).scrollY;
  await scroller.evaluate((el, d) => el?.scrollBy({ top: d, behavior: 'smooth' }), delta);
  await presenterPage.wait(900);
  return (await scrollBounds(scroller)).scrollY - before;
}

/**
 * Whether every match has `position: fixed` or sits inside an element that has it (e.g. a modal dialog). Scrolling the
 * window doesn't move them: scrolling for them would only move the page behind.
 */
export async function isPositionFixed(locator: Locator): Promise<boolean> {
  return await locator.evaluateAll(
    (elements) =>
      elements.length > 0 &&
      elements.every((el) => {
        for (let a: Element | null = el; a; a = a.parentElement)
          if (getComputedStyle(a).position === 'fixed') return true;
        return false;
      }),
  );
}

/**
 * Smoothly scrolls the element just into view within its scroller (see `Scroller`), unless it's already fully
 * visible, keeping `captionRoom` above it. Throws when it still isn't on screen.
 */
export async function scrollTo(
  presenterPage: PresenterPage,
  locator: Locator,
  method: string,
  captionRoom = CAPTION_ROOM,
): Promise<void> {
  const scroller = await scrollerOf(locator);
  try {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${method}: ${locator.toString()} has no bounding box`);
    const bounds = await scrollBounds(scroller, box);
    const delta = scrollDeltaForBox(box, bounds, captionRoom);
    if (delta && bounds.maxScroll > 0) await smoothScrollBy(presenterPage, scroller, delta);
    const moved = await locator.boundingBox();
    if (moved) assertInView(moved, await scrollBounds(scroller, moved), `${method}: ${locator.toString()}`);
  } finally {
    await scroller.dispose().catch(() => {});
  }
}

/** Smoothly scrolls the area into view within the scroller unless it already is. Returns the moved area. */
export async function scrollToArea(
  presenterPage: PresenterPage,
  scroller: Scroller,
  area: Box,
  captionRoom: number,
): Promise<Box> {
  const bounds = await scrollBounds(scroller, area);
  const delta = scrollDeltaForArea(area, bounds, captionRoom);
  if (!delta || bounds.maxScroll <= 0) return area;
  const scrolled = await smoothScrollBy(presenterPage, scroller, delta);
  return { ...area, y: area.y - scrolled };
}
