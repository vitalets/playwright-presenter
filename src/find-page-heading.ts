/** The page's main heading, which tells viewers which page they are on. */

import type { Locator, Page } from 'playwright-core';

/** Deepest heading level that can be the page's main heading; deeper ones label sections or cards. */
const MAX_LEVEL = 2;

/**
 * The page's main heading: the only visible one at the highest level, or `null` if it has none. Several headings at
 * that level are section headings, so the page has no main heading. Only levels 1–2 count. Only its text counts, not
 * the whole (often full-width) heading block. A heading covered by something else (e.g. the page's own heading behind
 * a modal dialog) doesn't count; one off screen does, as the helpers scroll to it.
 */
export async function findPageHeading(page: Page): Promise<Locator | null> {
  const headings = page.locator('h1, h2, h3, h4, h5, h6, [role="heading"]');
  const index = await headings.evaluateAll((elements, maxLevel) => {
    const covered = (el: Element, rect: DOMRect) => {
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return !!hit && !el.contains(hit);
    };
    const visible = elements
      .map((el, index) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const level = Number(el.getAttribute('aria-level') ?? el.tagName.slice(1)) || 2;
        return { el, index, level, rect: range.getBoundingClientRect(), text: el.textContent?.trim() };
      })
      .filter(
        ({ el, level, rect, text }) =>
          level <= maxLevel && text && rect.width > 0 && rect.height > 0 && !covered(el, rect),
      );
    const top = Math.min(...visible.map(({ level }) => level));
    const [only, other] = visible.filter(({ level }) => level === top);
    return only && !other ? only.index : -1;
  }, MAX_LEVEL);
  return index < 0 ? null : headings.nth(index);
}
