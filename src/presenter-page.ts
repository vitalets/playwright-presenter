/**
 * The presenter on one page: the page, the current options, the pointer, and the overlays, plus the helpers acting on
 * that page. A presenter has one per page of its browser context.
 *
 * Everything is drawn with `page.screencast.showOverlay`, which shows in the recording but not in the page DOM or
 * aria snapshots, and doesn't receive pointer events. Overlays are positioned in viewport coordinates and can't follow
 * page scrolling, so moving things are precomputed keyframe animations. All user overlays share one shadow root, so
 * keyframe and class names carry an id unique on the page (`nextId`).
 */

import type { Locator, Page } from 'playwright-core';
import { type HighlightOptions, highlight } from './highlight.js';
import type { PresenterOptionsResolved } from './options.js';
import { highlightPageHeading } from './page-heading.js';
import { click, fill, hover, showPointer } from './pointer.js';
import type { Overlay, Point, Size } from './types.js';
import { disposeOverlay, plural } from './utils.js';

export class PresenterPage {
  readonly page: Page;
  options: PresenterOptionsResolved;
  /**
   * The hand pointer. It's always on screen: each new overlay is shown before the previous one is removed, so it never
   * flickers.
   */
  readonly cursor: Point & { overlay: Overlay | null } = { x: 0, y: 0, overlay: null };
  disposed = false;
  #started = false;
  #counter = 0;
  #pending = new Map<ReturnType<typeof setTimeout>, Overlay>();
  /** The pointer being shown on a page that just opened: a helper waits for it, so it isn't shown twice. */
  #firstPointer: Promise<void> | undefined;

  constructor(page: Page, options: PresenterOptionsResolved) {
    this.page = page;
    this.options = options;
  }

  get enabled(): boolean {
    return this.options.enabled === 'auto' ? this.page.video() !== null : this.options.enabled;
  }

  /** Shows the pointer, if enabled: on a page opened from another one, `from` is where it was there. */
  showFirstPointer(from: Promise<Point | undefined>): void {
    if (!this.enabled) return;
    this.#firstPointer = from.then((at) => showPointer(this, at)).catch(() => {});
  }

  /** Changes the options. The pointer of a disabled presenter is removed; it comes back on the next helper call. */
  setOptions(options: PresenterOptionsResolved): void {
    const wasEnabled = this.enabled;
    this.options = options;
    if (wasEnabled && !this.enabled) {
      const overlay = this.cursor.overlay;
      this.cursor.overlay = null;
      void disposeOverlay(overlay);
    }
  }

  async highlightPageHeading(caption?: string): Promise<string> {
    await this.#firstPointer;
    if (!this.enabled) return 'Skipped: the presenter is disabled.';
    return await highlightPageHeading(this, caption);
  }

  async highlight(locator: Locator, caption?: string, options?: HighlightOptions): Promise<string> {
    await this.#firstPointer;
    const visible = await this.#visibleMatches('highlight', locator);
    if (!this.enabled) return `Highlighted ${await visible.count()} element(s).`;
    return await highlight(this, locator, visible, caption, options);
  }

  async click(locator: Locator, caption?: string): Promise<string> {
    await this.#firstPointer;
    const visible = await this.#exactlyOne('click', locator);
    if (this.enabled) return await click(this, visible, caption);
    await visible.click();
    return 'Clicked.';
  }

  async hover(locator: Locator, caption?: string): Promise<string> {
    await this.#firstPointer;
    const visible = await this.#exactlyOne('hover', locator);
    if (this.enabled) return await hover(this, visible, caption);
    await visible.hover();
    return 'Hovered.';
  }

  async fill(locator: Locator, text: string, caption?: string): Promise<string> {
    await this.#firstPointer;
    const visible = await this.#exactlyOne('fill', locator);
    if (this.enabled) return await fill(this, visible, text, caption);
    await visible.fill(text);
    return 'Filled.';
  }

  /**
   * A short pause before the presenter's first move on the page, so viewers take in the page before the pointer starts
   * moving. Without it, the first helper call moves the pointer as soon as the page shows up, which is hard to follow.
   * Later calls return right away.
   *
   * It lives in the presenter rather than as a wait in the scenario because:
   * - It runs once per page, so a tab opened mid-scenario (e.g. by a link) gets its pause too, with no extra wait for
   *   the scenario author to remember.
   * - Helpers skip it with the rest of the visuals when the presenter is disabled (e.g. a test run without a video),
   *   while a `page.waitForTimeout()` in the scenario would slow every run.
   *
   * It's short (`startPauseMs`, 500 ms by default): the time between starting the recording and the first helper call
   * already shows the still page.
   */
  async pauseAtStart(): Promise<void> {
    if (this.#started) return;
    this.#started = true;
    await this.wait(this.options.startPauseMs);
  }

  /** An id for keyframe and class names, unique on the page while a single presenter draws on it. */
  nextId(kind: string): string {
    return `pw-presenter-${kind}-${++this.#counter}`;
  }

  /** Shows an overlay until it's disposed. */
  show(html: string): Promise<Overlay> {
    // Overlays are shown without `duration` and removed by us: with a duration, `showOverlay` only returns after it ends.
    return this.page.screencast.showOverlay(html);
  }

  /** Removes the overlay after `ms`; `dispose()` removes it right away. */
  removeAfter(overlay: Overlay, ms: number): void {
    const timer = setTimeout(() => {
      this.#pending.delete(timer);
      void disposeOverlay(overlay);
    }, ms);
    this.#pending.set(timer, overlay);
  }

  wait(ms: number): Promise<void> {
    return this.page.waitForTimeout(ms);
  }

  viewport(): Promise<Size> {
    return this.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  }

  /** Height of fixed or sticky headers at the top of the page, which hide content scrolled under them. */
  topInset(): Promise<number> {
    return this.page.evaluate(topInsetInPage);
  }

  /** Removes the pointer and any pending overlays. */
  async dispose(): Promise<void> {
    this.disposed = true;
    const overlays = [...this.#pending.values(), this.cursor.overlay];
    for (const timer of this.#pending.keys()) clearTimeout(timer);
    this.#pending.clear();
    this.cursor.overlay = null;
    await Promise.all(overlays.map(disposeOverlay));
  }

  /**
   * Playwright's actions auto-wait for their element, but `locator.all()` and `locator.count()` return what is there
   * right away. On content that is still loading (e.g. a list after `goto`, a menu after a click) they would find
   * nothing and fail at once, so the helpers first wait for a visible match like Playwright's actions do. Only
   * visible matches count, so a hidden responsive duplicate matched first doesn't cost a timeout.
   */
  async #visibleMatches(method: string, locator: Locator): Promise<Locator> {
    const { timeout } = this.options;
    const visible = locator.filter({ visible: true });
    try {
      await visible.first().waitFor({ state: 'visible', timeout });
    } catch (error) {
      if (this.page.isClosed()) throw error;
      const hidden = await locator.count().catch(() => 0);
      throw new Error(
        `${method}: no visible element matches ${locator.toString()} after ${timeout / 1000}s` +
          (hidden ? ` (${plural(hidden, 'hidden match')})` : ''),
        { cause: error },
      );
    }
    return visible;
  }

  async #exactlyOne(method: string, locator: Locator): Promise<Locator> {
    const visible = await this.#visibleMatches(method, locator);
    const count = await visible.count();
    if (count !== 1)
      throw new Error(
        `${method}: the locator must match exactly 1 visible element, it matches ${count} (${locator.toString()})`,
      );
    return visible;
  }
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
