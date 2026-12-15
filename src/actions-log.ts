/** Viewport measurements for presenter actions across the pages of a browser context. */

import type { Page } from 'playwright-core';
import { END_GAP } from './scrolling.js';
import type { Box } from './types.js';

/** A measured presenter action. Viewport estimates and signed window scroll deltas are in CSS pixels. */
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

  /** Records the target before scrolling and the net window scroll once the action finishes. */
  async measure(
    page: Page,
    { method, caption, box, fixed, cursorSize }: ActionTarget,
    action: () => Promise<string>,
  ): Promise<string> {
    if (!box) return await action();
    const before = await scrollPosition(page).catch(() => undefined);
    if (!before) return await action();
    const highlighting = method === 'highlight' || method === 'highlightPageHeading';
    const tipX = box.x + box.width / (highlighting ? 1 : 2);
    const tipY = box.y + box.height / (highlighting ? 1 : 2);
    // Reserve a full cursor size from the fingertip so the estimate includes the whole hand.
    const clearance = highlighting ? Math.max(END_GAP, cursorSize) : cursorSize;
    const maxX = Math.max(box.x + box.width, tipX + cursorSize) + (fixed ? 0 : before.x);
    const maxY = Math.max(box.y + box.height, tipY + clearance) + (fixed ? 0 : before.y);
    const result = await action();
    const after = await scrollPosition(page).catch(() => undefined);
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

/** Reads the window scroll and identifies the document so navigation can't look like scrolling. */
function scrollPosition(page: Page) {
  return page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
    timeOrigin: performance.timeOrigin,
    url: location.href,
  }));
}
