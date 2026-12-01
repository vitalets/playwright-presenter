/** The presenter's options: the public type, the resolved one the helpers read, and the defaults. */

import type { Palette } from './types.js';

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

/** The options with defaults applied and colours flattened, as the helpers read them. */
export type PresenterOptionsResolved = {
  highlight: Palette;
  error: Palette;
  ripple: string | undefined;
  font: string;
  moveMs: number;
  fadeMs: number;
  timeout: number;
  startPauseMs: number;
  enabled: boolean | 'auto';
};

/**
 * Fallback fonts after the page's own body font. Linux runners may have no sans-serif system font, so
 * `system-ui, sans-serif` alone falls back to a serif one there.
 */
const DEFAULT_FONT = "system-ui, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";

export const DEFAULTS: PresenterOptionsResolved = {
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

/** Applies `options` over `base`; undefined fields keep the base value. */
export function resolveOptions(base: PresenterOptionsResolved, options: PresenterOptions): PresenterOptionsResolved {
  const defined = <T extends object>(o: T | undefined) =>
    Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;
  const { colors, ...rest } = options;
  return {
    ...base,
    ...defined(rest),
    highlight: { ...base.highlight, ...defined(colors?.highlight) },
    error: { ...base.error, ...defined(colors?.error) },
    ripple: colors?.ripple ?? base.ripple,
  };
}
