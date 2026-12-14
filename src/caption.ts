/** Captions: where they go, how they look, and how long they stay on screen. */

import type { PresenterPage } from './presenter-page.js';
import type { Box, Palette, Point, Size } from './types.js';
import { escapeHtml } from './utils.js';

/** Room kept above highlighted elements for their caption. */
export const CAPTION_ROOM = 72;
/** Height of the caption pill (28px line height plus vertical padding). */
export const CAPTION_HEIGHT = 44;
/** Total horizontal padding of the caption pill. */
const CAPTION_HORIZONTAL_PADDING = 32;
/** Minimum clearance on every side of a caption inside a highlight. */
const MIN_INSIDE_CLEARANCE = 20;
/** Minimum clearance on both sides of at least one axis inside a highlight. */
const LARGE_INSIDE_CLEARANCE = 50;
/** Minimum share of each usable viewport dimension for inside-first placement. */
const INSIDE_FIRST_VIEWPORT_SHARE = 0.5;
/** An inside caption must cover less than this share of the visible highlight. */
const MAX_INSIDE_AREA_SHARE = 0.15;
/** Minimum ratio of visible highlight width to caption width for centering above the highlight. */
const ABOVE_CENTER_WIDTH_RATIO = 2;

/** How long a highlight stays on screen: long enough to read the caption, or a short beat without one. */
export function holdTime(caption?: string): number {
  return caption ? Math.min(6500, Math.max(2800, 1500 + 70 * caption.length)) : 1800;
}

export type CaptionPlacement = {
  /** Top left corner of the caption, in viewport coordinates. */
  x: number;
  y: number;
  /** Caption size used for placement. */
  width: number;
  height: number;
  /** Max width for the caption element. */
  maxWidth: number;
  /** Center of the caption. */
  center: Point;
  /** Which rule placed it. */
  where: 'inside' | 'above' | 'below' | 'left' | 'right' | 'bottom';
};

/**
 * Large visible highlights try inside first. Other highlights try above, right, below, and left before inside.
 * Inside requires both edge clearance and a small caption relative to the visible highlight.
 * Pointer captions keep their original above-first placement.
 */
export function captionPlacement(
  captionLength: number,
  boxes: readonly Box[],
  { width, height }: Size,
  inset: number,
  highlightTextWidth?: number,
): CaptionPlacement {
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const maxWidth = Math.min(640, width - 32);
  // Estimated width of the caption pill: about 11px per character of 20px semibold text, plus padding.
  const w = Math.min(maxWidth, captionLength * 11 + CAPTION_HORIZONTAL_PADDING);
  const h = CAPTION_HEIGHT;
  const gap = 12;
  const clampX = (x: number, captionWidth = w) => Math.max(16, Math.min(x, width - captionWidth - 16));
  const clampY = (y: number) => Math.max(inset + 8, Math.min(y, height - h - 8));
  const fitsX = (x: number) => x >= 16 && x + w <= width - 16;
  type Spot = { x: number; y: number; fits: boolean; where: CaptionPlacement['where'] };
  const pointerInside: Spot = {
    x: (left + right - w) / 2,
    y: (top + bottom - h) / 2,
    fits: highlightTextWidth === undefined && bottom - top >= 4 * h && right - left >= w + 96,
    where: 'inside',
  };
  const visibleLeft = Math.max(left, 0);
  const visibleRight = Math.min(right, width);
  const visibleTop = Math.max(top, inset);
  const visibleBottom = Math.min(bottom, height);
  const measuredWidth =
    highlightTextWidth === undefined ? w : Math.min(maxWidth, highlightTextWidth) + CAPTION_HORIZONTAL_PADDING;
  const visibleWidth = visibleRight - visibleLeft;
  const visibleHeight = visibleBottom - visibleTop;
  const horizontalClearance = (visibleWidth - measuredWidth) / 2;
  const verticalClearance = (visibleHeight - h) / 2;
  const highlightInside: Spot = {
    x: visibleLeft + horizontalClearance,
    y: visibleTop + verticalClearance,
    fits:
      highlightTextWidth !== undefined &&
      Math.min(horizontalClearance, verticalClearance) >= MIN_INSIDE_CLEARANCE &&
      Math.max(horizontalClearance, verticalClearance) >= LARGE_INSIDE_CLEARANCE &&
      measuredWidth * h < visibleWidth * visibleHeight * MAX_INSIDE_AREA_SHARE,
    where: 'inside',
  };
  const aboveLeft =
    highlightTextWidth !== undefined && visibleWidth >= measuredWidth * ABOVE_CENTER_WIDTH_RATIO
      ? visibleLeft + horizontalClearance
      : left;
  const above: Spot = {
    x: clampX(aboveLeft, measuredWidth),
    y: top - gap - h,
    fits: top - gap - h >= inset + 8,
    where: 'above',
  };
  const leftX = left - gap - measuredWidth;
  const others: Spot[] = [
    { x: right + gap, y: clampY(top), fits: fitsX(right + gap), where: 'right' },
    { x: clampX(left), y: bottom + gap, fits: bottom + gap + h <= height - 8, where: 'below' },
    { x: leftX, y: clampY(top), fits: leftX >= 16 && left - gap <= width - 16, where: 'left' },
  ];
  const fallback: Spot = { x: (width - w) / 2, y: height - h - 24, fits: true, where: 'bottom' };
  const insideFirst =
    visibleWidth >= width * INSIDE_FIRST_VIEWPORT_SHARE &&
    visibleHeight >= (height - inset) * INSIDE_FIRST_VIEWPORT_SHARE;
  const candidates = insideFirst
    ? [highlightInside, above, pointerInside, ...others]
    : [above, pointerInside, ...others, highlightInside];
  const spot = candidates.find((candidate) => candidate.fits) ?? fallback;
  const captionWidth = spot === highlightInside || spot.where === 'above' || spot.where === 'left' ? measuredWidth : w;
  return {
    x: spot.x,
    y: spot.y,
    width: captionWidth,
    height: h,
    maxWidth,
    center: { x: spot.x + captionWidth / 2, y: spot.y + h / 2 },
    where: spot.where,
  };
}

/**
 * Shows the html for `ms`, fading it in and out within that time; elements with the `${id}-rise` class also slide up
 * slightly while fading in.
 */
export function fadedHtml(id: string, html: string, ms: number, fadeMs: number): string {
  const fade = Math.min(50, (fadeMs / ms) * 100).toFixed(2);
  const fadeEnd = (100 - Number(fade)).toFixed(2);
  return (
    `<style>@keyframes ${id} { 0% { opacity: 0; } ${fade}% { opacity: 1; } ${fadeEnd}% { opacity: 1; } 100% { opacity: 0; } }` +
    `@keyframes ${id}-rise { from { translate: 0 8px; } to { translate: 0 0; } }` +
    `.${id}-rise { animation: ${id}-rise ${fadeMs}ms ease-out both; }</style>` +
    `<div style="animation: ${id} ${ms}ms linear both">${html}</div>`
  );
}

/** The caption pill at the placement, to be wrapped with `fadedHtml(riseId, …)`. */
export function captionHtml(
  caption: string,
  spot: CaptionPlacement,
  palette: Palette,
  font: string,
  riseClass: string,
): string {
  const style =
    `position:absolute; padding:8px ${CAPTION_HORIZONTAL_PADDING / 2}px; font:600 20px/28px ${font}; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.3);` +
    ` max-width:${spot.maxWidth}px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; background:${palette.caption}; color:#111827;`;
  return `<div class="${riseClass}" style="${style} left:${spot.x}px; top:${spot.y}px">${escapeHtml(caption)}</div>`;
}

/**
 * Linux runners may have no sans-serif system font. Use the site's own (already loaded) font first; overlays live in
 * the page, so its @font-face rules apply. Read per caption, as the page may have navigated since.
 */
export async function captionFont(presenterPage: PresenterPage): Promise<string> {
  const site = await presenterPage.page
    .evaluate(() => getComputedStyle(document.body).fontFamily)
    .then((font) => (font ? `${font.replace(/"/g, "'")}, ` : ''))
    .catch(() => '');
  return site + presenterPage.options.font;
}

/** Measures the caption in its rendered font so wide glyphs are included in the inside clearance. */
async function captionTextWidth(presenterPage: PresenterPage, caption: string, font: string): Promise<number> {
  return await presenterPage.page.evaluate(
    ({ caption, font }) => {
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('Cannot measure caption text without a 2D canvas context');
      context.font = `600 20px ${font}`;
      return context.measureText(caption).width;
    },
    { caption, font },
  );
}

/** Shows the caption, fading in and out within `ms`. Doesn't wait. */
export async function showCaption(
  presenterPage: PresenterPage,
  caption: string,
  boxes: Box[],
  colors: Palette,
  ms: number,
  preferInside = false,
): Promise<void> {
  const font = await captionFont(presenterPage);
  const textWidth = preferInside ? await captionTextWidth(presenterPage, caption, font) : undefined;
  const spot = captionPlacement(
    caption.length,
    boxes,
    await presenterPage.viewport(),
    await presenterPage.topInset(),
    textWidth,
  );
  const id = presenterPage.nextId('fade');
  const html = captionHtml(caption, spot, colors, font, `${id}-rise`);
  const overlay = await presenterPage.show(fadedHtml(id, html, ms, presenterPage.options.fadeMs));
  presenterPage.removeAfter(overlay, ms);
}
