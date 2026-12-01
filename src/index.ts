import type { BrowserContext, Locator, Page } from 'playwright-core';
import { type HighlightOptions, highlight } from './highlight.js';
import { DEFAULTS, type PresenterOptions, resolveOptions } from './options.js';
import { highlightPageHeading } from './page-heading.js';
import { click, fill, hover, showPointer } from './pointer.js';
import { createPresenterState, disposeOverlay, type PresenterState } from './state.js';
import { createTabsTracker } from './tabs-tracker.js';
import type { Point } from './types.js';
import { plural } from './utils.js';

export type { HighlightOptions } from './highlight.js';
export type { PresenterOptions } from './options.js';

export type Presenter = {
  /**
   * Drag-selects the page's main heading, then shows the caption that tells viewers which page they are on. Without
   * `page`, it's the active page: the one opened last or the one the last helper acted on, whichever came later.
   */
  highlightPageHeading(caption?: string, page?: Page): Promise<string>;
  /** Drags one selection over the area of all visible matches (scrolling along), then shows the caption. */
  highlight(locator: Locator, caption?: string, options?: HighlightOptions): Promise<string>;
  /**
   * Clicks with the hand pointer moving there first, and a ripple. With a caption, the pointer rests on the element
   * while the caption is read, then clicks. Needs exactly 1 visible match.
   */
  click(locator: Locator, caption?: string): Promise<string>;
  /** Hovers with the hand pointer moving there first, showing the caption, if any. Needs exactly 1 visible match. */
  hover(locator: Locator, caption?: string): Promise<string>;
  /**
   * Clicks (showing the caption, if any), clears, then types the text key by key, so viewers watch it being typed.
   * Disabled, it's a plain instant `fill()`. Needs exactly 1 visible match.
   */
  fill(locator: Locator, text: string, caption?: string): Promise<string>;
  /**
   * Changes options after creation. When using playwright-cli, it's the only way to set them: `run-code --filename`
   * can't pass arguments to the bundle.
   */
  configure(options: PresenterOptions): void;
  /** Removes the pointers and any pending overlays, and stops following new pages. */
  dispose(): Promise<void>;
};

/**
 * Playwright's actions auto-wait for their element, but `locator.all()` and `locator.count()` return what is there
 * right away. On content that is still loading (e.g. a list after `goto`, a menu after a click) they would find
 * nothing and fail at once, so the helpers first wait for a visible match like Playwright's actions do. Only
 * visible matches count, so a hidden responsive duplicate matched first doesn't cost a timeout.
 */
async function visibleMatches(state: PresenterState, method: string, locator: Locator): Promise<Locator> {
  const { timeout } = state.options;
  const visible = locator.filter({ visible: true });
  try {
    await visible.first().waitFor({ state: 'visible', timeout });
  } catch (error) {
    if (state.page.isClosed()) throw error;
    const hidden = await locator.count().catch(() => 0);
    throw new Error(
      `${method}: no visible element matches ${locator.toString()} after ${timeout / 1000}s` +
        (hidden ? ` (${plural(hidden, 'hidden match')})` : ''),
      { cause: error },
    );
  }
  return visible;
}

async function exactlyOne(state: PresenterState, method: string, locator: Locator): Promise<Locator> {
  const visible = await visibleMatches(state, method, locator);
  const count = await visible.count();
  if (count !== 1)
    throw new Error(
      `${method}: the locator must match exactly 1 visible element, it matches ${count} (${locator.toString()})`,
    );
  return visible;
}

function isEnabled({ options, page }: PresenterState): boolean {
  return options.enabled === 'auto' ? page.video() !== null : options.enabled;
}

/**
 * Creates a presenter for the pages of the browser context: the open ones and those opened later (e.g. a link to a
 * new tab). Each page gets its own hand pointer, shown right away (unless disabled), at the center of the viewport or,
 * on a page opened from another one, where the pointer was there. Helpers act on the page of their locator. Nothing
 * is added to the pages.
 */
export async function createPresenter(context: BrowserContext, options: PresenterOptions = {}): Promise<Presenter> {
  let resolved = resolveOptions(DEFAULTS, options);
  const states = new Map<Page, PresenterState>();
  /** The pointers being shown on pages that just opened: a helper waits for its page's, so it isn't shown twice. */
  const pointers = new Map<Page, Promise<void>>();
  const tabs = createTabsTracker();

  const addPage = (page: Page): PresenterState => {
    const state = createPresenterState(page, resolved);
    states.set(page, state);
    tabs.activate(page);
    page.once('close', () => {
      states.delete(page);
      pointers.delete(page);
      tabs.forget(page);
      void state.dispose();
    });
    if (isEnabled(state))
      pointers.set(
        page,
        showPointerFromOpener(state).catch(() => {}),
      );
    return state;
  };

  /** The pointer of a page opened from another one continues from where it was there, e.g. on the clicked link. */
  const showPointerFromOpener = async (state: PresenterState) => {
    const opener = await state.page.opener();
    const from = opener && states.get(opener)?.cursor;
    await showPointer(state, from?.overlay ? ({ x: from.x, y: from.y } satisfies Point) : undefined);
  };

  const stateOf = async (page: Page): Promise<PresenterState> => {
    const state = states.get(page) ?? addPage(page);
    tabs.activate(page);
    await pointers.get(page);
    return state;
  };

  const onPage = (page: Page) => void addPage(page);
  context.on('page', onPage);

  const presenter: Presenter = {
    async highlightPageHeading(caption, page = tabs.getActive()) {
      if (!page) throw new Error('highlightPageHeading: the browser context has no open page');
      const state = await stateOf(page);
      if (!isEnabled(state)) return 'Skipped: the presenter is disabled.';
      return await highlightPageHeading(state, caption);
    },

    async highlight(locator, caption, options) {
      const state = await stateOf(locator.page());
      const visible = await visibleMatches(state, 'highlight', locator);
      if (!isEnabled(state)) return `Highlighted ${await visible.count()} element(s).`;
      return await highlight(state, locator, visible, caption, options);
    },

    async click(locator, caption) {
      const state = await stateOf(locator.page());
      const visible = await exactlyOne(state, 'click', locator);
      if (isEnabled(state)) return await click(state, visible, caption);
      await visible.click();
      return 'Clicked.';
    },

    async hover(locator, caption) {
      const state = await stateOf(locator.page());
      const visible = await exactlyOne(state, 'hover', locator);
      if (isEnabled(state)) return await hover(state, visible, caption);
      await visible.hover();
      return 'Hovered.';
    },

    async fill(locator, text, caption) {
      const state = await stateOf(locator.page());
      const visible = await exactlyOne(state, 'fill', locator);
      if (isEnabled(state)) return await fill(state, visible, text, caption);
      await visible.fill(text);
      return 'Filled.';
    },

    configure(options) {
      const wereEnabled = new Map([...states.values()].map((state) => [state, isEnabled(state)]));
      resolved = resolveOptions(resolved, options);
      for (const [state, wasEnabled] of wereEnabled) {
        state.options = resolved;
        // The pointer of a disabled presenter is removed; it comes back on the next helper call when re-enabled.
        if (wasEnabled && !isEnabled(state)) {
          const overlay = state.cursor.overlay;
          state.cursor.overlay = null;
          void disposeOverlay(overlay);
        }
      }
    },

    async dispose() {
      context.off('page', onPage);
      await Promise.all([...states.values()].map((state) => state.dispose()));
    },
  };

  for (const page of context.pages()) addPage(page);
  await Promise.all(pointers.values());
  return presenter;
}
