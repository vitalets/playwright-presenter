/** Scrolling elements and areas into view, with as little scrolling as possible, as scrolling is hard to follow. */

import type { ElementHandle, Frame, JSHandle, Locator } from 'playwright-core';
import { CAPTION_ROOM } from './caption.js';
import { frameOf, frameViewOf } from './frames.js';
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

/**
 * The part of the screen where a scroller shows its content, in main-frame viewport coordinates (in an iframe, clipped
 * to the part of it that shows), and its scroll position.
 */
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

/** The scroller of the locator's first match or of the element, see `Scroller`. Dispose of it after use. */
export async function scrollerOf(target: Locator | ElementHandle): Promise<Scroller> {
  const handle = 'first' in target ? await target.first().elementHandle() : target;
  try {
    return await handle.evaluateHandle((node) => {
      const el = node as Element;
      for (let a: Element | null = el; a; a = a.parentElement) {
        const style = getComputedStyle(a);
        const root = a === document.documentElement || a === document.body;
        if (a !== el && !root && /^(auto|scroll|overlay)$/.test(style.overflowY) && a.scrollHeight > a.clientHeight)
          return a;
        if (style.position === 'fixed') return null;
      }
      return document.scrollingElement ?? document.documentElement;
    });
  } finally {
    if (handle !== target) await handle.dispose();
  }
}

/**
 * The scroller's bounds and scroll position. Fixed or sticky headers covering its top are found from its topmost
 * element down; the search stops at one at least half the scroller tall: that's an overlay layer (e.g. a modal's
 * backdrop), not a header, and whatever is under it is covered. One with `target`'s center in it (e.g. a sticky header
 * with a button) is the target's own layer and doesn't cover it.
 */
export async function scrollBounds(scroller: Scroller, target?: Box): Promise<ScrollBounds> {
  const view = await frameViewOf(await frameOf(scroller));
  const inFrame = view && target ? { ...target, x: target.x - view.x, y: target.y - view.y } : target;
  const bounds = await scrollBoundsInFrame(scroller, inFrame);
  if (!view) return bounds;
  // In an iframe, the bounds are measured in its viewport: move them on screen, to the part of the iframe that shows.
  const top = Math.max(bounds.top + view.y, view.top);
  const bottom = Math.min(bounds.bottom + view.y, view.bottom);
  return { ...bounds, top, bottom, below: view.screenHeight - bottom };
}

/** `scrollBounds` in the viewport coordinates of the scroller's own frame. */
async function scrollBoundsInFrame(scroller: Scroller, target?: Box): Promise<ScrollBounds> {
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
 * above for the caption. For a tall area, only bring the start into view if the pointer can't start there
 * with END_GAP below it. The highlight scrolls along to the end.
 */
export function scrollDeltaForArea(area: Box, { top, bottom }: Bounds, captionRoom: number): number {
  if (area.y >= top && area.y + area.height <= bottom - END_GAP) return 0;
  if (area.height > bottom - top - captionRoom - END_GAP) {
    if (area.y >= top && area.y <= bottom - END_GAP) return 0;
    return area.y - top - SCROLL_MARGIN;
  }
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

/** Interpolate the highlight's evenly spaced scroll positions with the same linear timing as its CSS keyframes. */
export async function scrollAlong(scroller: Scroller, ms: number, positions: number[]): Promise<void> {
  await scroller.evaluate(
    (el, { ms, positions }) =>
      new Promise<void>((resolve, reject) => {
        const start = performance.now();
        const last = positions.length - 1;
        const frame = (now: number) => {
          const t = Math.max(0, Math.min(1, (now - start) / ms));
          const index = Math.min(Math.floor(t * last), last - 1);
          const from = positions[index];
          const to = positions[index + 1];
          if (from === undefined || to === undefined) return reject(new Error('Missing highlight scroll position'));
          el?.scrollTo({ top: from + (to - from) * (t * last - index), behavior: 'instant' });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
    { ms, positions },
  );
}

/** Duration of a smooth scroll, ms at speed 1. */
const SCROLL_MS = 700;
/** Rest after a smooth scroll, so viewers settle before the next move, ms at speed 1. */
const AFTER_SCROLL_MS = 200;

/**
 * Smoothly scrolls by `delta`, with ease-in-out timing paced by `speed`, and returns how far it actually scrolled. It
 * animates the scroll itself rather than with `behavior: 'smooth'`, whose duration the browser picks.
 */
async function smoothScrollBy(presenterPage: PresenterPage, scroller: Scroller, delta: number): Promise<number> {
  const before = (await scrollBounds(scroller)).scrollY;
  await scroller.evaluate(
    (el, { delta, ms }) =>
      new Promise<void>((resolve) => {
        if (!el) return resolve();
        const from = el.scrollTop;
        const to = Math.min(Math.max(0, from + delta), el.scrollHeight - el.clientHeight);
        const start = performance.now();
        const frame = (now: number) => {
          const t = ms > 0 ? Math.max(0, Math.min(1, (now - start) / ms)) : 1;
          const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
          el.scrollTo({ top: from + (to - from) * eased, behavior: 'instant' });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
    { delta, ms: presenterPage.ms(SCROLL_MS) },
  );
  await presenterPage.wait(AFTER_SCROLL_MS);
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
 * visible, keeping `captionRoom` above it. In an iframe, the documents holding it scroll first. Throws when it still
 * isn't on screen.
 */
export async function scrollTo(
  presenterPage: PresenterPage,
  locator: Locator,
  method: string,
  captionRoom = CAPTION_ROOM,
): Promise<void> {
  const scroller = await scrollerOf(locator);
  try {
    const found = await locator.boundingBox();
    if (!found) throw new Error(`${method}: ${locator.toString()} has no bounding box`);
    const deltaFor = (b: Box, bounds: Bounds) => scrollDeltaForBox(b, bounds, captionRoom);
    const box = await scrollToFrame(presenterPage, await frameOf(scroller), found, deltaFor);
    const bounds = await scrollBounds(scroller, box);
    const delta = scrollDeltaForBox(box, bounds, captionRoom);
    if (delta && bounds.maxScroll > 0) await smoothScrollBy(presenterPage, scroller, delta);
    const moved = await locator.boundingBox();
    if (moved) assertInView(moved, await scrollBounds(scroller, moved), `${method}: ${locator.toString()}`);
  } finally {
    await scroller.dispose().catch(() => {});
  }
}

/**
 * Smoothly scrolls the area into view within the scroller unless it already is; in an iframe, the documents holding it
 * scroll first. Returns the moved area.
 */
export async function scrollToArea(
  presenterPage: PresenterPage,
  scroller: Scroller,
  area: Box,
  captionRoom: number,
): Promise<Box> {
  const deltaFor = (a: Box, bounds: Bounds) => scrollDeltaForArea(a, bounds, captionRoom);
  const shown = await scrollToFrame(presenterPage, await frameOf(scroller), area, deltaFor);
  const bounds = await scrollBounds(scroller, shown);
  const delta = deltaFor(shown, bounds);
  if (!delta || bounds.maxScroll <= 0) return shown;
  const scrolled = await smoothScrollBy(presenterPage, scroller, delta);
  return { ...shown, y: shown.y - scrolled };
}

/**
 * For a box inside an iframe, scrolls the documents holding the iframe, outermost first, by `deltaFor` for the box
 * clamped to the iframe, so the part of the iframe it's in (or will be scrolled to) comes into view. Returns the box
 * moved along. Does nothing in the main frame.
 */
async function scrollToFrame(
  presenterPage: PresenterPage,
  frame: Frame | null,
  box: Box,
  deltaFor: (box: Box, bounds: Bounds) => number,
): Promise<Box> {
  const parent = frame?.parentFrame();
  if (!frame || !parent) return box;
  const element = await frame.frameElement();
  try {
    const before = await element.boundingBox();
    if (!before) return box;
    const clamped = { ...box, y: Math.max(before.y, Math.min(box.y, before.y + before.height - box.height)) };
    const inParent = await scrollToFrame(presenterPage, parent, clamped, deltaFor);
    const scroller = await scrollerOf(element);
    try {
      const bounds = await scrollBounds(scroller, inParent);
      const delta = deltaFor(inParent, bounds);
      if (delta && bounds.maxScroll > 0) await smoothScrollBy(presenterPage, scroller, delta);
    } finally {
      await scroller.dispose().catch(() => {});
    }
    const after = await element.boundingBox();
    return after ? { ...box, x: box.x + after.x - before.x, y: box.y + after.y - before.y } : box;
  } finally {
    await element.dispose();
  }
}
