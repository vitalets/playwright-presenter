/**
 * What a presenter's helpers share on one page: the page, the current options, the pointer, and the overlays. A
 * presenter has one state per page of its browser context.
 *
 * Everything is drawn with `page.screencast.showOverlay`, which shows in the recording but not in the page DOM or
 * aria snapshots, and doesn't receive pointer events. Overlays are positioned in viewport coordinates and can't follow
 * page scrolling, so moving things are precomputed keyframe animations. All user overlays share one shadow root, so
 * keyframe and class names carry a per-presenter unique id (`nextId`).
 */

import type { Page } from 'playwright-core';
import type { PresenterOptionsResolved } from './options.js';
import type { Overlay, Point, Size } from './types.js';

export type PresenterState = {
  readonly page: Page;
  options: PresenterOptionsResolved;
  /**
   * The hand pointer. It's always on screen: each new overlay is shown before the previous one is removed, so it never
   * flickers.
   */
  readonly cursor: Point & { overlay: Overlay | null };
  /** Set by the first helper call, which pauses before acting so viewers get a first impression of the page. */
  started: boolean;
  disposed: boolean;
  /** An id unique across presenters, and within a millisecond, for keyframe and class names. */
  nextId(kind: string): string;
  /** Shows an overlay until it's disposed. */
  show(html: string): Promise<Overlay>;
  /** Removes the overlay after `ms`; `dispose()` removes it right away. */
  removeAfter(overlay: Overlay, ms: number): void;
  wait(ms: number): Promise<void>;
  viewport(): Promise<Size>;
  /** Height of fixed or sticky headers at the top of the page, which hide content scrolled under them. */
  topInset(): Promise<number>;
  /** Removes the pointer and any pending overlays. */
  dispose(): Promise<void>;
};

/** Removes the overlay, if any. Failures are ignored: the page may have closed. */
export async function disposeOverlay(overlay: Overlay | null): Promise<void> {
  if (overlay) await overlay.dispose().catch(() => {});
}

/**
 * Runs in the page. Goes from the topmost element down and stops at a fixed or sticky one at least half the screen
 * tall: that's an overlay layer (e.g. a modal's backdrop), not a header, and whatever is under it is covered.
 */
function topInsetInPage(): number {
  let bottom = 0;
  for (const el of document.elementsFromPoint(innerWidth / 2, 1)) {
    const { position } = getComputedStyle(el);
    if (position !== 'fixed' && position !== 'sticky') continue;
    const rect = el.getBoundingClientRect();
    if (rect.height >= innerHeight / 2) break;
    bottom = Math.max(bottom, rect.bottom);
  }
  return bottom;
}

export function createPresenterState(page: Page, options: PresenterOptionsResolved): PresenterState {
  const instance = Math.random().toString(36).slice(2, 8);
  let counter = 0;
  const pending = new Map<ReturnType<typeof setTimeout>, Overlay>();
  const state: PresenterState = {
    page,
    options,
    cursor: { x: 0, y: 0, overlay: null },
    started: false,
    disposed: false,
    nextId: (kind) => `pw-presenter-${instance}-${kind}-${++counter}`,
    // Overlays are shown without `duration` and removed by us: with a duration, `showOverlay` only returns after it ends.
    show: (html) => page.screencast.showOverlay(html),
    removeAfter(overlay, ms) {
      const timer = setTimeout(() => {
        pending.delete(timer);
        void disposeOverlay(overlay);
      }, ms);
      pending.set(timer, overlay);
    },
    wait: (ms) => page.waitForTimeout(ms),
    viewport: () => page.evaluate(() => ({ width: innerWidth, height: innerHeight })),
    topInset: () => page.evaluate(topInsetInPage),
    async dispose() {
      state.disposed = true;
      const overlays = [...pending.values(), state.cursor.overlay];
      for (const timer of pending.keys()) clearTimeout(timer);
      pending.clear();
      state.cursor.overlay = null;
      await Promise.all(overlays.map(disposeOverlay));
    },
  };
  return state;
}
