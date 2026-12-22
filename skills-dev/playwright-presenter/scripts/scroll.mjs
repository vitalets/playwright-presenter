/**
 * Plan combined vertical pre-scrolls at the final viewport. Action numbers are one-based.
 * playwright-cli --raw run-code 'page => page.presenter.getActions()' | node scroll.mjs
 */
import { readActions } from './actions.mjs';

/** Absolute scroll positions that show the whole area below any clipped or covered part of the scrollport. */
function range({ container, area }) {
  const top = area.y - container.insetTop;
  return {
    min: Math.max(0, Math.ceil(top + area.height - container.height)),
    max: Math.min(container.maxScrollTop, Math.floor(top)),
  };
}

/** A different scroller, a scrolling drag or a movement between actions breaks the sequence. */
function continues(previous, next) {
  const a = previous.container;
  const b = next.container;
  return (
    a.id === b.id &&
    !next.scrollDuringHighlight &&
    b.scrollTop === a.scrollTop + previous.scrollY &&
    a.maxScrollTop === b.maxScrollTop &&
    a.height === b.height &&
    a.width === b.width &&
    a.insetTop === b.insetTop &&
    a.scrollHeight === b.scrollHeight
  );
}

/**
 * Leave already visible actions alone. At each pre-scroll, intersect the ranges of the longest run that fits
 * together. The nearest point in the intersection keeps the movement minimal. Single scrolls stay with the
 * presenter, which can also handle selections taller than the available space.
 */
function plan(actions) {
  const scrolls = [];
  for (let i = 0; i < actions.length; i++) {
    const first = actions[i];
    if (!first.scrollY || first.scrollDuringHighlight) continue;
    let { min, max } = range(first);
    const { id, scrollTop } = first.container;
    if (min > max || (scrollTop >= min && scrollTop <= max)) continue;
    let end = i;
    let moves = 1;
    while (end + 1 < actions.length && continues(actions[end], actions[end + 1])) {
      const next = actions[end + 1];
      const limits = range(next);
      if (Math.max(min, limits.min) > Math.min(max, limits.max)) break;
      min = Math.max(min, limits.min);
      max = Math.min(max, limits.max);
      if (next.scrollY) moves++;
      end++;
    }
    if (moves < 2) continue;
    const position = Math.max(min, Math.min(max, scrollTop));
    scrolls.push({ beforeAction: i + 1, throughAction: end + 1, containerId: id, scrollTop: position });
    i = end;
  }
  return scrolls;
}

try {
  console.log(JSON.stringify({ scrolls: plan(await readActions()) }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
