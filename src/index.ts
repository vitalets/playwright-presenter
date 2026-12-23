import type { BrowserContext, Locator, Page } from 'playwright-core';
import { ActionsLog, type PresenterAction } from './actions-log.js';
import type { HighlightOptions } from './highlight.js';
import { DEFAULTS, type PresenterOptions, type PresenterOptionsResolved, resolveOptions } from './options.js';
import type { ClickOptions } from './presenter-page.js';
import { PresenterPage } from './presenter-page.js';
import { runScenario, type StepFn } from './scenario.js';
import type { Point, Size } from './types.js';

export type { PresenterAction } from './actions-log.js';
export type { Dialog } from './dialogs/index.js';
export type { HighlightOptions } from './highlight.js';
export type { PresenterOptions } from './options.js';
export type { ClickOptions } from './presenter-page.js';
export type { StepFn } from './scenario.js';

/** Measurements from one successful scenario. The viewport is null without an active page or configured size. */
export type ScenarioResult = {
  steps: string[];
  viewport: Size | null;
  actions: PresenterAction[];
};

/**
 * A presenter for the pages of the browser context: the open ones and those opened later (e.g. a link to a new tab).
 * Each page gets its own hand pointer, shown right away (unless disabled), at the center of the viewport or, on a page
 * opened from another one, where the pointer was there. Helpers act on the page of their locator. Nothing is added to
 * the pages.
 */
export class Presenter {
  #context: BrowserContext;
  #options: PresenterOptionsResolved;
  /**
   * The open pages, the active one last. Playwright has no notion of an active tab: every page reports itself visible
   * and focused, and `bringToFront` changes nothing observable. So the active tab is emulated as the one opened last
   * or the one the last helper acted on, whichever came later; closing it makes the previous one active again.
   */
  #pages = new Map<Page, PresenterPage>();
  /** Shared across tabs only while a scenario is running. */
  #actions: ActionsLog | undefined;
  #onPage = (page: Page) => void this.#addPage(page);

  constructor(context: BrowserContext, options: PresenterOptions = {}) {
    this.#context = context;
    this.#options = resolveOptions(DEFAULTS, options);
    context.on('page', this.#onPage);
    for (const page of context.pages()) this.#addPage(page);
  }

  /**
   * Drag-selects the page's main heading, then shows the caption that tells viewers which page they are on. Without
   * `page`, it's the active page: the one opened last or the one the last helper acted on, whichever came later.
   */
  async highlightPageHeading(caption: string, page = [...this.#pages.keys()].at(-1)): Promise<string> {
    requireHighlightCaption(caption, 'highlightPageHeading');
    if (!page) throw new Error('highlightPageHeading: the browser context has no open page');
    return await this.#pageOf(page).highlightPageHeading(caption);
  }

  /** Drags one selection over the area of all visible matches (scrolling along), then shows the caption. */
  async highlight(locator: Locator, caption: string, options?: HighlightOptions): Promise<string> {
    requireHighlightCaption(caption, 'highlight');
    return await this.#pageOf(locator.page()).highlight(locator, caption, options);
  }

  /**
   * Clicks with the hand pointer moving there first, and a ripple. With a caption, the pointer rests on the element
   * while the caption is read, then clicks. Needs exactly 1 visible match.
   *
   * `options.dialog` declares the dialog the click opens, and how to answer it. The presenter draws it for viewers
   * (real ones never show in a recording) with the pointer answering it, then answers the real one the same way:
   * - `{ type: 'upload', files }`: the file chooser; the files, as absolute paths, are set on it.
   * - `{ type: 'alert', message }`, `{ type: 'confirm', message, accept }`, `{ type: 'prompt', message, accept, text }`:
   *   the message must match the real one.
   * - `{ type: 'beforeunload', accept }`: leaving a page with unsaved changes; `accept` leaves.
   *
   * It fails when the click opens no such dialog within 5 s, or another one; a JS dialog is dismissed then.
   */
  async click(locator: Locator, caption?: string, options?: ClickOptions): Promise<string> {
    return await this.#pageOf(locator.page()).click(locator, caption, options);
  }

  /** Hovers with the hand pointer moving there first, showing the caption, if any. Needs exactly 1 visible match. */
  async hover(locator: Locator, caption?: string): Promise<string> {
    return await this.#pageOf(locator.page()).hover(locator, caption);
  }

  /**
   * Clicks (showing the caption, if any), clears, then types the text key by key, so viewers watch it being typed.
   * Disabled, it's a plain instant `fill()`. Needs exactly 1 visible match.
   */
  async fill(locator: Locator, text: string, caption?: string): Promise<string> {
    return await this.#pageOf(locator.page()).fill(locator, text, caption);
  }

  /**
   * Runs a scenario as numbered steps: `step(title, action, check?)` runs the action, then the check that waits for
   * what the step should show, and returns what the action returned; the check gets it too. After all checks pass, returns the
   * steps, active viewport and measured actions. A failed step reports its number, title, failed action or check
   * and the steps that passed before it. Only one scenario can run at a time on a presenter.
   *
   * File choosers and dialogs of all pages are taken over while it runs, so they don't stop playwright-cli's
   * `run-code` midway: one that no click declares (`click(locator, caption, { dialog })`) fails the step, and a
   * dialog is dismissed.
   */
  async scenario(body: (step: StepFn) => Promise<void>): Promise<ScenarioResult> {
    if (this.#actions) throw new Error('A scenario is already running on this presenter');
    const actions = new ActionsLog();
    this.#actions = actions;
    for (const presenterPage of this.#pages.values()) {
      presenterPage.actions = actions;
      presenterPage.dialogGuard.enter();
    }
    try {
      const steps = await runScenario(async (step) => {
        await this.#throwOnModals(() =>
          body((title, action, check) =>
            step(
              title,
              () => this.#throwOnModals(action),
              check && ((result) => this.#throwOnModals(() => check(result))),
            ),
          ),
        );
      });
      const viewport = [...this.#pages.keys()].at(-1)?.viewportSize() ?? null;
      return { steps, viewport, actions: actions.entries };
    } finally {
      this.#actions = undefined;
      for (const presenterPage of this.#pages.values()) {
        presenterPage.actions = undefined;
        presenterPage.dialogGuard.exit();
      }
      await actions.dispose();
    }
  }

  /**
   * Changes options after creation. When using playwright-cli, it's the only way to set them: `run-code --filename`
   * can't pass arguments to the bundle.
   */
  setOptions(options: PresenterOptions): void {
    this.#options = resolveOptions(this.#options, options);
    for (const presenterPage of this.#pages.values()) presenterPage.setOptions(this.#options);
  }

  /** Returns the current options with defaults applied. */
  getOptions(): Readonly<PresenterOptionsResolved> {
    return this.#options;
  }

  /** Removes the pointers and any pending overlays, and stops following new pages. */
  async dispose(): Promise<void> {
    this.#context.off('page', this.#onPage);
    await Promise.all([...this.#pages.values()].map((presenterPage) => presenterPage.dispose()));
  }

  #addPage(page: Page): PresenterPage {
    const presenterPage = new PresenterPage(page, this.#options);
    this.#pages.set(page, presenterPage);
    if (this.#actions) {
      presenterPage.actions = this.#actions;
      presenterPage.dialogGuard.enter();
    }
    page.once('close', () => {
      this.#pages.delete(page);
      void presenterPage.dispose();
    });
    presenterPage.showFirstPointer(this.#pointerOnOpener(page));
    return presenterPage;
  }

  /** Runs `fn`, then throws if a file chooser or dialog opened unexpected on a page; that's the reason if `fn` fails. */
  async #throwOnModals<T>(fn: () => Promise<T>): Promise<T> {
    const throwIfUnexpected = () => {
      for (const presenterPage of this.#pages.values()) presenterPage.dialogGuard.throwIfUnexpected();
    };
    try {
      const result = await fn();
      await Promise.all([...this.#pages.values()].map((presenterPage) => presenterPage.dialogGuard.settle()));
      throwIfUnexpected();
      return result;
    } catch (error) {
      throwIfUnexpected();
      throw error;
    }
  }

  /** The pointer of a page opened from another one continues from where it was there, e.g. on the clicked link. */
  async #pointerOnOpener(page: Page): Promise<Point | undefined> {
    const opener = await page.opener();
    return opener ? this.#pages.get(opener)?.cursor.position : undefined;
  }

  /** Returns the page's presenter page and makes the page the active one. */
  #pageOf(page: Page): PresenterPage {
    const presenterPage = this.#pages.get(page);
    if (!presenterPage) return this.#addPage(page);
    // Re-inserting moves the page to the end of the map.
    this.#pages.delete(page);
    this.#pages.set(page, presenterPage);
    return presenterPage;
  }
}

/** Rejects missing or blank captions from JavaScript callers. */
function requireHighlightCaption(caption: string, method: 'highlight' | 'highlightPageHeading'): void {
  if (typeof caption !== 'string' || !caption.trim()) {
    throw new TypeError(`${method}: a non-blank caption is required`);
  }
}
