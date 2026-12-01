/** The page's main heading, highlighted by `highlightPageHeading` to tell viewers which page they are on. */

import { selectBoxes } from './highlight.js';
import { showPointer } from './pointer.js';
import { type Box, pauseAtStart, type Stage } from './stage.js';

/**
 * Runs in the page. The text area of the main heading: the highest level, topmost visible one. Only its text, not the
 * whole (often full-width) heading block. A heading covered by something else (e.g. the page's own heading behind a
 * modal dialog) doesn't count; one off screen does, as the helpers scroll to it. `positionFixed` as in
 * `positionFixedInPage` in `scrolling.ts` (a function passed to `page.evaluate` can't call it).
 */
function mainHeadingInPage(): { box: Box; positionFixed: boolean } | null {
  const covered = (el: Element, rect: DOMRect) => {
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && !el.contains(hit);
  };
  const visible = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')]
    .map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const level = Number(el.getAttribute('aria-level') ?? el.tagName.slice(1)) || 2;
      return { el, level, rect: range.getBoundingClientRect(), text: el.textContent.trim() };
    })
    .filter(({ el, rect, text }) => text && rect.width > 0 && rect.height > 0 && !covered(el, rect))
    .sort((a, b) => a.level - b.level || a.rect.top - b.rect.top);
  const heading = visible[0];
  if (!heading) return null;
  const { el, rect } = heading;
  let positionFixed = false;
  for (let a: Element | null = el; a && !positionFixed; a = a.parentElement)
    positionFixed = getComputedStyle(a).position === 'fixed';
  return { box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, positionFixed };
}

/** Drag-selects the page's main heading, then shows the caption. */
export async function highlightPageHeading(stage: Stage, caption?: string): Promise<string> {
  await showPointer(stage);
  await pauseAtStart(stage);
  const heading = await stage.page.evaluate(mainHeadingInPage);
  if (!heading) {
    await stage.wait(1500);
    return 'No heading found.';
  }
  const holdMs = await selectBoxes(stage, [heading.box], caption, stage.settings.highlight, heading.positionFixed);
  // A bit longer, so the drag overlay is gone before the pointer moves on.
  await stage.wait(holdMs + 300);
  return 'Shown.';
}
