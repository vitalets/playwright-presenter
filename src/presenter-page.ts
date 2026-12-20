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
import type { ActionsLog } from './actions-log.js';
import { Cursor } from './cursor.js';
import { DialogGuard } from './dialog-guard.js';
import { clickWithDialog, type Dialog, validateDialog } from './dialogs/index.js';
import { findPageHeading } from './find-page-heading.js';
import { type HighlightOptions, highlight } from './highlight.js';
import type { PresenterOptionsResolved } from './options.js';
import { isPositionFixed, scrollerOf } from './scrolling.js';
import type { Overlay, Point, Size } from './types.js';
import { disposeOverlay, plural } from './utils.js';

export type ClickOptions = { dialog?: Dialog };

export class PresenterPage {
  readonly page: Page;
  options: PresenterOptionsResolved;
  readonly cursor = new Cursor(this);
  readonly dialogGuard: DialogGuard;
  readonly actions: ActionsLog;
  disposed = false;
  #started = false;
  #counter = 0;
  #pending = new Map<ReturnType<typeof setTimeout>, Overlay>();
  /** The pointer being shown on a page that just opened: a helper waits for it, so it isn't shown twice. */
  #firstPointer: Promise<void> | undefined;

  constructor(page: Page, options: PresenterOptionsResolved, actions: ActionsLog) {
    this.page = page;
    this.options = options;
    this.dialogGuard = new DialogGuard(page);
    this.actions = actions;
  }

  get enabled(): boolean {
    return this.options.enabled === 'auto' ? this.page.video() !== null : this.options.enabled;
  }

  /** Shows the pointer, if enabled: on a page opened from another one, `from` is where it was there. */
  showFirstPointer(from: Promise<Point | undefined>): void {
    if (!this.enabled) return;
    this.#firstPointer = from.then((at) => this.cursor.show(at)).catch(() => {});
  }

  /** Changes the options. The pointer of a disabled presenter is removed; it comes back on the next helper call. */
  setOptions(options: PresenterOptionsResolved): void {
    const wasEnabled = this.enabled;
    this.options = options;
    if (wasEnabled && !this.enabled) void this.cursor.hide();
  }

  /** Drag-selects the text of the page's main heading, then shows the caption. */
  async highlightPageHeading(caption?: string): Promise<string> {
    await this.#firstPointer;
    if (!this.enabled) return 'Skipped: the presenter is disabled.';
    await this.cursor.show();
    await this.pauseAtStart();
    const heading = await findPageHeading(this.page);
    if (heading) return await highlight(this, 'highlightPageHeading', heading, heading, caption, { area: 'text' });
    await this.wait(1500);
    return 'No heading found.';
  }

  async highlight(locator: Locator, caption?: string, options?: HighlightOptions): Promise<string> {
    await this.#firstPointer;
    const visible = await this.#visibleMatches('highlight', locator);
    if (!this.enabled) return `Highlighted ${await visible.count()} element(s).`;
    return await highlight(this, 'highlight', locator, visible, caption, options);
  }

  async click(locator: Locator, caption?: string, options?: ClickOptions): Promise<string> {
    const dialog = validateDialog(options?.dialog);
    return await this.#actOnTarget('click', locator, caption, async (visible) => {
      if (dialog) return await clickWithDialog(this, visible, caption, dialog);
      if (this.enabled) return await this.cursor.click(visible, caption);
      await visible.click();
      return 'Clicked.';
    });
  }

  async hover(locator: Locator, caption?: string): Promise<string> {
    return await this.#actOnTarget('hover', locator, caption, async (visible) => {
      if (this.enabled) return await this.cursor.hover(visible, caption);
      await visible.hover();
      return 'Hovered.';
    });
  }

  async fill(locator: Locator, text: string, caption?: string): Promise<string> {
    return await this.#actOnTarget('fill', locator, caption, async (visible) => {
      if (this.enabled) return await this.cursor.fill(visible, text, caption);
      await visible.fill(text);
      return 'Filled.';
    });
  }

  async #actOnTarget(
    method: 'click' | 'hover' | 'fill',
    locator: Locator,
    caption: string | undefined,
    action: (visible: Locator) => Promise<string>,
  ): Promise<string> {
    await this.#firstPointer;
    return await this.withDialogGuard(async () => {
      const visible = await this.#exactlyOne(method, locator);
      const [box, fixed] = await Promise.all([visible.boundingBox(), isPositionFixed(visible)]).catch(
        () => [null, false] as const,
      );
      const { cursorSize } = this.options;
      const scroller = await scrollerOf(visible);
      try {
        return await this.actions.measure(scroller, { method, caption, box, fixed, cursorSize }, () => action(visible));
      } finally {
        // The action may have navigated away, which already disposed of the handle.
        await scroller.dispose().catch(() => {});
      }
    });
  }

  /**
   * Runs `fn` with the page's file choosers and dialogs taken over (see `DialogGuard`), then throws if one opened
   * unexpected. That error is the reason when `fn` fails too, e.g. waiting for what a dismissed dialog would show.
   */
  async withDialogGuard<T>(fn: () => Promise<T>): Promise<T> {
    this.dialogGuard.enter();
    try {
      const result = await fn();
      await this.dialogGuard.settle();
      this.dialogGuard.throwIfUnexpected();
      return result;
    } catch (error) {
      this.dialogGuard.throwIfUnexpected();
      throw error;
    } finally {
      this.dialogGuard.exit();
    }
  }

  /**
   * A pause before the presenter's first move on the page, so viewers take in the page before the pointer starts
   * moving. Without it, the first helper call moves the pointer as soon as the page shows up, which is hard to follow.
   * Later calls return right away.
   *
   * It lives in the presenter rather than as a wait in the scenario because:
   * - It runs once per page, so a tab opened mid-scenario (e.g. by a link) gets its pause too, with no extra wait for
   *   the scenario author to remember.
   * - Helpers skip it with the rest of the visuals when the presenter is disabled (e.g. a test run without a video),
   *   while a `page.waitForTimeout()` in the scenario would slow every run.
   *
   * `startPauseMs` is 1500 ms by default: the scenario often runs right after `video-start`, so this pause is all the
   * still page viewers get. A longer still start (the agent thinking before the scenario) is cut back to 1.5 s by the
   * skill's post-process script.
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

  /** Removes the overlay after `value` ms at the current `speed` (see `ms`); `dispose()` removes it right away. */
  removeAfter(overlay: Overlay, value: number): void {
    const timer = setTimeout(() => {
      this.#pending.delete(timer);
      void disposeOverlay(overlay);
    }, this.ms(value));
    this.#pending.set(timer, overlay);
  }

  /** A presenter duration at the current `speed`: `value` is the duration at speed 1, ms. */
  ms(value: number): number {
    return value / this.options.speed;
  }

  /** Waits for a presenter duration at the current `speed` (see `ms`). The app's own timing isn't paced this way. */
  wait(value: number): Promise<void> {
    return this.page.waitForTimeout(this.ms(value));
  }

  viewport(): Promise<Size> {
    return this.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  }

  /**
   * Height of fixed or sticky headers at the top of the page, which hide content scrolled under them. Goes from the
   * topmost element down and stops at a fixed or sticky one at least half the screen tall: that's an overlay layer
   * (e.g. a modal's backdrop), not a header, and whatever is under it is covered.
   */
  topInset(): Promise<number> {
    return this.page.evaluate(() => {
      let bottom = 0;
      for (const el of document.elementsFromPoint(innerWidth / 2, 1)) {
        const { position } = getComputedStyle(el);
        if (position !== 'fixed' && position !== 'sticky') continue;
        const rect = el.getBoundingClientRect();
        if (rect.height >= innerHeight / 2) break;
        bottom = Math.max(bottom, rect.bottom);
      }
      return bottom;
    });
  }

  /** Removes the pointer and any pending overlays. */
  async dispose(): Promise<void> {
    this.disposed = true;
    const overlays = [...this.#pending.values()];
    for (const timer of this.#pending.keys()) clearTimeout(timer);
    this.#pending.clear();
    await Promise.all([this.cursor.hide(), ...overlays.map(disposeOverlay)]);
  }

  /**
   * Playwright's actions auto-wait for their element, but `locator.all()` and `locator.count()` return what is there
   * right away. On content that is still loading (e.g. a list after `goto`, a menu after a click) they would find
   * nothing and fail at once, so the helpers first wait for a visible match like Playwright's actions do, up to the
   * page's default timeout. Only visible matches count, so a hidden responsive duplicate matched first doesn't cost a
   * timeout.
   */
  async #visibleMatches(method: string, locator: Locator): Promise<Locator> {
    const visible = locator.filter({ visible: true });
    try {
      await visible.first().waitFor({ state: 'visible' });
    } catch (error) {
      if (this.page.isClosed()) throw error;
      const hidden = await locator.count().catch(() => 0);
      throw new Error(
        `${method}: no visible element matches ${locator.toString()}` +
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
