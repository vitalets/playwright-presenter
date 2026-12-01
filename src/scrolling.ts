/** Scrolling elements and areas into view, with as little scrolling as possible, as scrolling is hard to follow. */

import type { Locator } from 'playwright-core';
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
 * Scroll delta that brings the area into view: 0 when it's already visible and ends END_GAP above the bottom (the
 * caption then goes wherever there's room); for an area further down, just enough to show its bottom edge END_GAP
 * above the bottom, which leaves the room above it for the caption; for one above, just enough to show it with room
 * above for the caption. An area too tall for the screen goes right below the header, and the drag scrolls along to
 * its end.
 */
export function scrollDeltaForArea(area: Box, height: number, inset: number, captionRoom: number): number {
  if (area.y >= inset && area.y + area.height <= height - END_GAP) return 0;
  if (area.height > height - inset - captionRoom - END_GAP) return area.y - inset - SCROLL_MARGIN;
  if (area.y + area.height > height - END_GAP) return area.y + area.height - height + END_GAP;
  return area.y - inset - captionRoom;
}

/**
 * Scroll delta that brings a click or hover target into view, keeping room for a caption above it and the hand below
 * it. 0 when it's already fully visible.
 */
export function scrollDeltaForBox(box: Box, height: number, inset: number): number {
  if (box.y >= inset && box.y + box.height <= height) return 0;
  if (box.height > height - inset - CAPTION_ROOM - POINTER_MARGIN) return box.y + box.height / 2 - (inset + height) / 2;
  if (box.y + box.height > height) return box.y + box.height - height + POINTER_MARGIN;
  return box.y - inset - CAPTION_ROOM;
}

/**
 * Runs in the page. Scrolls along with the drag overlay, using the same formula as `dragState` in `highlight.ts`
 * (functions passed to `page.evaluate` can't import it).
 */
export function scrollAlongInPage(args: {
  scroll0: number;
  maxScroll: number;
  ms: number;
  areaY: number;
  areaHeight: number;
  height: number;
  endGap: number;
}): Promise<void> {
  const { scroll0, maxScroll, ms, areaY, areaHeight, height, endGap } = args;
  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      const yInPage = scroll0 + areaY + areaHeight * (1 - (1 - t) ** 3);
      const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - height + endGap));
      window.scrollTo({ top: scroll, behavior: 'instant' });
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

const getScrollY = (presenterPage: PresenterPage) => presenterPage.page.evaluate(() => window.scrollY);

async function smoothScrollBy(presenterPage: PresenterPage, delta: number): Promise<number> {
  const before = await getScrollY(presenterPage);
  await presenterPage.page.evaluate((d) => {
    window.scrollBy({ top: d, behavior: 'smooth' });
  }, delta);
  await presenterPage.wait(900);
  return (await getScrollY(presenterPage)) - before;
}

/**
 * Runs in the page. Whether every element has `position: fixed` or sits inside an element that has it (e.g. a modal
 * dialog). Scrolling the window doesn't move them: scrolling for them would only move the page behind.
 */
function positionFixedInPage(elements: Element[]): boolean {
  return (
    elements.length > 0 &&
    elements.every((el) => {
      for (let a: Element | null = el; a; a = a.parentElement)
        if (getComputedStyle(a).position === 'fixed') return true;
      return false;
    })
  );
}

/** Whether every match has `position: fixed` or sits inside an element that has it, see `positionFixedInPage`. */
export async function isPositionFixed(locator: Locator): Promise<boolean> {
  return await locator.evaluateAll(positionFixedInPage);
}

/**
 * Smoothly scrolls the element just into view, unless it's already fully visible or `isPositionFixed`. Content in a
 * fixed element's own scrollable body isn't scrolled into view yet.
 */
export async function scrollTo(presenterPage: PresenterPage, locator: Locator, method: string): Promise<void> {
  if (await isPositionFixed(locator)) return;
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${method}: ${locator.toString()} has no bounding box`);
  const delta = scrollDeltaForBox(box, (await presenterPage.viewport()).height, await presenterPage.topInset());
  if (delta) await smoothScrollBy(presenterPage, delta);
}

/**
 * Smoothly scrolls the area into view unless it already is, or it's `positionFixed` (see `positionFixedInPage`).
 * Returns the moved area.
 */
export async function scrollToArea(
  presenterPage: PresenterPage,
  area: Box,
  captionRoom: number,
  positionFixed: boolean,
): Promise<Box> {
  if (positionFixed) return area;
  const delta = scrollDeltaForArea(
    area,
    (await presenterPage.viewport()).height,
    await presenterPage.topInset(),
    captionRoom,
  );
  if (!delta) return area;
  const scrolled = await smoothScrollBy(presenterPage, delta);
  return { ...area, y: area.y - scrolled };
}
