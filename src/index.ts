import type { Locator, Page } from 'playwright-core';
import { DEFAULT_FONT } from './caption.js';
import { type HighlightOptions, highlight } from './highlight.js';
import { showPage } from './page-header.js';
import { click, fill, hover, showPointer } from './pointer.js';
import { createStage, disposeOverlay, type Palette, type Settings, type Stage } from './stage.js';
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
  /** When false, helpers only perform the real actions (click/hover/fill) and skip all visuals and waits. Default true. */
  enabled?: boolean;
};

export type Presenter = {
  /** Drag-selects the page's main heading, then shows the caption that tells viewers which page they are on. */
  showPage(caption?: string): Promise<string>;
  /** Drags one selection over the area of all visible matches (scrolling along), then shows the caption. */
  highlight(locator: Locator, caption?: string, options?: HighlightOptions): Promise<string>;
  /**
   * Clicks with the hand pointer moving there first, and a ripple. With a caption, the pointer rests on the element
   * while the caption is read, then clicks. Needs exactly 1 visible match.
   */
  click(locator: Locator, caption?: string): Promise<string>;
  /** Hovers with the hand pointer moving there first, showing the caption, if any. Needs exactly 1 visible match. */
  hover(locator: Locator, caption?: string): Promise<string>;
  /** Clicks (showing the caption, if any), clears, then types the text key by key. Needs exactly 1 visible match. */
  fill(locator: Locator, text: string, caption?: string): Promise<string>;
  /** Changes options after creation (used from run-code, which can't pass arguments to the file). */
  configure(options: PresenterOptions): void;
  /** Removes the pointer and any pending overlays. */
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
  enabled: true,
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

/**
 * Creates a presenter for the page. The hand pointer appears at the center of the viewport right away (unless
 * `enabled` is false) and stays on screen until `dispose()`. Nothing is added to `page`.
 */
export async function createPresenter(page: Page, options: PresenterOptions = {}): Promise<Presenter> {
  const stage = createStage(page, merge(DEFAULTS, options));
  const enabled = () => stage.settings.enabled;

  const presenter: Presenter = {
    async showPage(caption) {
      if (!enabled()) return 'Skipped: the presenter is disabled.';
      return await showPage(stage, caption);
    },

    async highlight(locator, caption, options) {
      const visible = await visibleMatches(stage, 'highlight', locator);
      if (!enabled()) return `Highlighted ${await visible.count()} element(s).`;
      return await highlight(stage, locator, visible, caption, options);
    },

    async click(locator, caption) {
      const visible = await exactlyOne(stage, 'click', locator);
      if (enabled()) return await click(stage, visible, caption);
      await visible.click();
      return 'Clicked.';
    },

    async hover(locator, caption) {
      const visible = await exactlyOne(stage, 'hover', locator);
      if (enabled()) return await hover(stage, visible, caption);
      await visible.hover();
      return 'Hovered.';
    },

    async fill(locator, text, caption) {
      const visible = await exactlyOne(stage, 'fill', locator);
      if (enabled()) return await fill(stage, visible, text, caption);
      await visible.fill(text);
      return 'Filled.';
    },

    configure(options) {
      const wasEnabled = enabled();
      stage.settings = merge(stage.settings, options);
      // The pointer of a disabled presenter is removed; it comes back on the next helper call when re-enabled.
      if (wasEnabled && !enabled()) {
        const overlay = stage.cursor.overlay;
        stage.cursor.overlay = null;
        void disposeOverlay(overlay);
      }
    },

    dispose: () => stage.dispose(),
  };

  if (enabled()) await showPointer(stage);
  return presenter;
}
