/**
 * Tracks the active tab of a browser context. Playwright has no such notion: every page reports itself visible and
 * focused, and `bringToFront` changes nothing observable. So the active tab is emulated as the one opened last or
 * the one the last helper acted on, whichever came later; closing it makes the previous one active again.
 */
import type { Page } from 'playwright-core';

export type TabsTracker = {
  /** The active page, or undefined when no page is open. */
  getActive(): Page | undefined;
  /** Makes the page the active one (on opening it, or when a helper acts on it). */
  activate(page: Page): void;
  /** Drops a closed page; the previously active one becomes active again. */
  forget(page: Page): void;
};

export function createTabsTracker(): TabsTracker {
  /** The open pages, the active one last. */
  const recent: Page[] = [];
  const forget = (page: Page) => {
    const i = recent.indexOf(page);
    if (i >= 0) recent.splice(i, 1);
  };
  return {
    getActive: () => recent.at(-1),
    activate(page) {
      forget(page);
      recent.push(page);
    },
    forget,
  };
}
