/** Viewport measurements for presenter actions across the pages of a browser context. */

import { fingertipOffset } from './cursor.js';
import { END_GAP, type Scroller, scrollBounds } from './scrolling.js';
import type { Box } from './types.js';

/**
 * A measured presenter action. Viewport estimates and signed scroll deltas of the target's scroller (the page, or the
 * container that scrolls it) are in CSS pixels.
 */
export type PresenterAction = {
  method: 'highlightPageHeading' | 'highlight' | 'click' | 'hover' | 'fill';
  caption?: string;
  maxX: number;
  maxY: number;
  scrollX: number;
  scrollY: number;
};

type ActionTarget = {
  method: PresenterAction['method'];
  caption: string | undefined;
  box: Box | null;
  fixed: boolean;
  cursorSize: number;
};

export class ActionsLog {
  #actions: PresenterAction[] = [];

  snapshot(): PresenterAction[] {
    return this.#actions.map((action) => ({ ...action }));
  }

  /** Records the target before scrolling and the net scroll of its scroller once the action finishes. */
  async measure(
    scroller: Scroller,
    { method, caption, box, fixed, cursorSize }: ActionTarget,
    action: () => Promise<string>,
  ): Promise<string> {
    if (!box) return await action();
    const before = await scrollPosition(scroller).catch(() => undefined);
    if (!before) return await action();
    const highlighting = method === 'highlight' || method === 'highlightPageHeading';
    const tipX = box.x + box.width / (highlighting ? 1 : 2);
    const tipY = box.y + box.height / (highlighting ? 1 : 2);
    const cursorRight = tipX - fingertipOffset(cursorSize).x + cursorSize;
    const maxX = Math.max(box.x + box.width, cursorRight) + (fixed ? 0 : before.x);
    const clearance = highlighting ? Math.max(END_GAP, cursorSize) : cursorSize;
    // Below an inner scroller, the viewport also needs room for what's under it (e.g. a toolbar).
    const maxY = Math.max(box.y + box.height, tipY + clearance) + (fixed ? 0 : before.y + before.below);
    const result = await action();
    const after = await scrollPosition(scroller).catch(() => undefined);
    const sameDocument = after?.timeOrigin === before.timeOrigin && after.url === before.url;
    this.#actions.push({
      method,
      ...(caption === undefined ? {} : { caption }),
      maxX,
      maxY,
      scrollX: sameDocument ? after.x - before.x : 0,
      scrollY: sameDocument ? after.y - before.y : 0,
    });
    return result;
  }
}

/** Reads the scroller's position and identifies the document so navigation can't look like scrolling. */
async function scrollPosition(scroller: Scroller) {
  const [bounds, document] = await Promise.all([
    scrollBounds(scroller),
    scroller.evaluate(() => ({ timeOrigin: performance.timeOrigin, url: location.href })),
  ]);
  return { x: bounds.scrollX, y: bounds.scrollY, below: bounds.below, ...document };
}
