import type { BrowserContext, Locator, Page } from 'playwright-core';
import { DEFAULT_FONT } from './caption.js';
import { type HighlightOptions, highlight } from './highlight.js';
import { highlightPageHeading } from './page-heading.js';
import { click, fill, hover, showPointer } from './pointer.js';
import { createStage, disposeOverlay, type Palette, type Point, type Settings, type Stage } from './stage.js';
import { createTabsTracker } from './tabs-tracker.js';
import { plural } from './utils.js';

export type { HighlightOptions } from './highlight.js';

export type PresenterOptions = {
  /** Selection and caption colours. */
  colors?: {
    highlight?: Palette;
    error?: Palette;
    /** Ripple colour; defaults to the highlight caption colour. */
    ripple?: string;
  };
  /** Font stack for captions, appended after the page's own body font. */
  font?: string;
  /** Pointer move duration, ms. Default 800. */
  moveMs?: number;
  /** Fade in/out duration, ms. Default 450. */
  fadeMs?: number;
  /** How long helpers wait for a visible match, ms. Default 20000. */
  timeout?: number;
  /** Pause before the first helper call, ms, so viewers see the page first. Default 500. */
  startPauseMs?: number;
  /**
   * When false, helpers only perform the real actions (click/hover/fill) and skip all visuals and waits. `'auto'`
   * (default) shows the visuals on the pages that record a video (`page.video()`, e.g. Playwright Test's `video`
   * option), so the same test also runs fast without recording. Recording with `page.screencast.start()` (e.g.
   * playwright-cli's `video-start`) leaves `page.video()` null: pass `true` then.
   */
  enabled?: boolean | 'auto';
};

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

const DEFAULTS: Settings = {
  highlight: { caption: '#facc15', fill: 'rgba(250, 204, 21, .38)' },
  error: { caption: '#f87171', fill: 'rgba(248, 113, 113, .38)' },
  ripple: undefined,
  font: DEFAULT_FONT,
  moveMs: 800,
  fadeMs: 450,
  timeout: 20000,
  startPauseMs: 500,
  enabled: 'auto',
};

function merge(settings: Settings, options: PresenterOptions): Settings {
  const defined = <T extends object>(o: T | undefined) =>
    Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;
  const { colors, ...rest } = options;
  return {
    ...settings,
    ...defined(rest),
    highlight: { ...settings.highlight, ...defined(colors?.highlight) },
    error: { ...settings.error, ...defined(colors?.error) },
    ripple: colors?.ripple ?? settings.ripple,
  };
}

/**
 * Playwright's actions auto-wait for their element, but `locator.all()` and `locator.count()` return what is there
 * right away. On content that is still loading (e.g. a list after `goto`, a menu after a click) they would find
 * nothing and fail at once, so the helpers first wait for a visible match like Playwright's actions do. Only
 * visible matches count, so a hidden responsive duplicate matched first doesn't cost a timeout.
 */
async function visibleMatches(stage: Stage, method: string, locator: Locator): Promise<Locator> {
  const { timeout } = stage.settings;
  const visible = locator.filter({ visible: true });
  try {
    await visible.first().waitFor({ state: 'visible', timeout });
  } catch (error) {
    if (stage.page.isClosed()) throw error;
    const hidden = await locator.count().catch(() => 0);
    throw new Error(
      `${method}: no visible element matches ${locator.toString()} after ${timeout / 1000}s` +
        (hidden ? ` (${plural(hidden, 'hidden match')})` : ''),
      { cause: error },
    );
  }
  return visible;
}

async function exactlyOne(stage: Stage, method: string, locator: Locator): Promise<Locator> {
  const visible = await visibleMatches(stage, method, locator);
  const count = await visible.count();
  if (count !== 1)
    throw new Error(
      `${method}: the locator must match exactly 1 visible element, it matches ${count} (${locator.toString()})`,
    );
  return visible;
}

function isEnabled({ settings, page }: Stage): boolean {
  return settings.enabled === 'auto' ? page.video() !== null : settings.enabled;
}

/**
 * Creates a presenter for the pages of the browser context: the open ones and those opened later (e.g. a link to a
 * new tab). Each page gets its own hand pointer, shown right away (unless disabled), at the center of the viewport or,
 * on a page opened from another one, where the pointer was there. Helpers act on the page of their locator. Nothing
 * is added to the pages.
 */
export async function createPresenter(context: BrowserContext, options: PresenterOptions = {}): Promise<Presenter> {
  let settings = merge(DEFAULTS, options);
  const stages = new Map<Page, Stage>();
  /** The pointers being shown on pages that just opened: a helper waits for its page's, so it isn't shown twice. */
  const pointers = new Map<Page, Promise<void>>();
  const tabs = createTabsTracker();

  const addPage = (page: Page): Stage => {
    const stage = createStage(page, settings);
    stages.set(page, stage);
    tabs.activate(page);
    page.once('close', () => {
      stages.delete(page);
      pointers.delete(page);
      tabs.forget(page);
      void stage.dispose();
    });
    if (isEnabled(stage))
      pointers.set(
        page,
        showPointerFromOpener(stage).catch(() => {}),
      );
    return stage;
  };

  /** The pointer of a page opened from another one continues from where it was there, e.g. on the clicked link. */
  const showPointerFromOpener = async (stage: Stage) => {
    const opener = await stage.page.opener();
    const from = opener && stages.get(opener)?.cursor;
    await showPointer(stage, from?.overlay ? ({ x: from.x, y: from.y } satisfies Point) : undefined);
  };

  const stageOf = async (page: Page): Promise<Stage> => {
    const stage = stages.get(page) ?? addPage(page);
    tabs.activate(page);
    await pointers.get(page);
    return stage;
  };

  const onPage = (page: Page) => void addPage(page);
  context.on('page', onPage);

  const presenter: Presenter = {
    async highlightPageHeading(caption, page = tabs.getActive()) {
      if (!page) throw new Error('highlightPageHeading: the browser context has no open page');
      const stage = await stageOf(page);
      if (!isEnabled(stage)) return 'Skipped: the presenter is disabled.';
      return await highlightPageHeading(stage, caption);
    },

    async highlight(locator, caption, options) {
      const stage = await stageOf(locator.page());
      const visible = await visibleMatches(stage, 'highlight', locator);
      if (!isEnabled(stage)) return `Highlighted ${await visible.count()} element(s).`;
      return await highlight(stage, locator, visible, caption, options);
    },

    async click(locator, caption) {
      const stage = await stageOf(locator.page());
      const visible = await exactlyOne(stage, 'click', locator);
      if (isEnabled(stage)) return await click(stage, visible, caption);
      await visible.click();
      return 'Clicked.';
    },

    async hover(locator, caption) {
      const stage = await stageOf(locator.page());
      const visible = await exactlyOne(stage, 'hover', locator);
      if (isEnabled(stage)) return await hover(stage, visible, caption);
      await visible.hover();
      return 'Hovered.';
    },

    async fill(locator, text, caption) {
      const stage = await stageOf(locator.page());
      const visible = await exactlyOne(stage, 'fill', locator);
      if (isEnabled(stage)) return await fill(stage, visible, text, caption);
      await visible.fill(text);
      return 'Filled.';
    },

    configure(options) {
      const wereEnabled = new Map([...stages.values()].map((stage) => [stage, isEnabled(stage)]));
      settings = merge(settings, options);
      for (const [stage, wasEnabled] of wereEnabled) {
        stage.settings = settings;
        // The pointer of a disabled presenter is removed; it comes back on the next helper call when re-enabled.
        if (wasEnabled && !isEnabled(stage)) {
          const overlay = stage.cursor.overlay;
          stage.cursor.overlay = null;
          void disposeOverlay(overlay);
        }
      }
    },

    async dispose() {
      context.off('page', onPage);
      await Promise.all([...stages.values()].map((stage) => stage.dispose()));
    },
  };

  for (const page of context.pages()) addPage(page);
  await Promise.all(pointers.values());
  return presenter;
}
