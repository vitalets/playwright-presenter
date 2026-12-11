import type { BrowserContext, Locator, Page } from 'playwright-core';
import type { HighlightOptions } from './highlight.js';
import { DEFAULTS, type PresenterOptions, type PresenterOptionsResolved, resolveOptions } from './options.js';
import { PresenterPage } from './presenter-page.js';
import { runScenario, type StepFn } from './scenario.js';
import type { Point } from './types.js';

export type { HighlightOptions } from './highlight.js';
export type { PresenterOptions } from './options.js';
export type { StepFn } from './scenario.js';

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
  async highlightPageHeading(caption?: string, page = [...this.#pages.keys()].at(-1)): Promise<string> {
    if (!page) throw new Error('highlightPageHeading: the browser context has no open page');
    return await this.#pageOf(page).highlightPageHeading(caption);
  }

  /** Drags one selection over the area of all visible matches (scrolling along), then shows the caption. */
  async highlight(locator: Locator, caption?: string, options?: HighlightOptions): Promise<string> {
    return await this.#pageOf(locator.page()).highlight(locator, caption, options);
  }

  /**
   * Clicks with the hand pointer moving there first, and a ripple. With a caption, the pointer rests on the element
   * while the caption is read, then clicks. Needs exactly 1 visible match.
   */
  async click(locator: Locator, caption?: string): Promise<string> {
    return await this.#pageOf(locator.page()).click(locator, caption);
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
   * what the step should show, and returns what the action returned; the check gets it too. Returns the steps that
   * passed, each with its action's message. A failed step throws an error with its number and title, whether its
   * action or its check failed, and the steps that passed before it.
   */
  async scenario(body: (step: StepFn) => Promise<void>): Promise<string[]> {
    return await runScenario(body);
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
    page.once('close', () => {
      this.#pages.delete(page);
      void presenterPage.dispose();
    });
    presenterPage.showFirstPointer(this.#pointerOnOpener(page));
    return presenterPage;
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
