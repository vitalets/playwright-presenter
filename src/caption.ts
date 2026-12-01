/** Captions: where they go next to a selection, how they look, and how long they stay on screen. */

import type { Box, Palette, Point, Size, Stage } from './stage.js';
import { escapeHtml } from './utils.js';

/** Room kept above highlighted elements for their caption. */
export const CAPTION_ROOM = 72;
/** Estimated height of the caption pill (20px semibold text, 28px line height, plus padding). */
export const CAPTION_HEIGHT = 44;

/**
 * Fallback fonts after the page's own body font. Linux runners may have no sans-serif system font, so
 * `system-ui, sans-serif` alone falls back to a serif one there.
 */
export const DEFAULT_FONT = "system-ui, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";

/** How long a highlight stays on screen: long enough to read the caption, or a short beat without one. */
export function holdTime(caption?: string): number {
  return caption ? Math.min(6500, Math.max(2800, 1500 + 70 * caption.length)) : 1800;
}

export type CaptionPlacement = {
  /** Top left corner of the caption, in viewport coordinates. */
  x: number;
  y: number;
  /** Estimated caption size. */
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
 * Places a caption for the selected boxes:
 * - above the selection whenever there is room, so captions show up consistently in the same place;
 * - else in the middle of the selection when it's large enough to hold it with plenty of room around (e.g. a group
 *   of cards filling the screen), so it reads as a label of the whole area;
 * - else to the right of it (a heading under a sticky header usually has room there), then below, then to the left,
 *   in that fixed order so the same element always gets the same spot;
 * - as a last resort at the bottom of the screen over the page.
 */
export function captionPlacement(
  captionLength: number,
  boxes: readonly Box[],
  { width, height }: Size,
  inset: number,
): CaptionPlacement {
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const maxWidth = Math.min(640, width - 32);
  // Estimated width of the caption pill: about 11px per character of 20px semibold text, plus padding.
  const w = Math.min(maxWidth, captionLength * 11 + 32);
  const h = CAPTION_HEIGHT;
  const gap = 12;
  const clampX = (x: number) => Math.max(16, Math.min(x, width - w - 16));
  const clampY = (y: number) => Math.max(inset + 8, Math.min(y, height - h - 8));
  const fitsX = (x: number) => x >= 16 && x + w <= width - 16;
  type Spot = { x: number; y: number; fits: boolean; where: CaptionPlacement['where'] };
  const inside: Spot = {
    x: (left + right - w) / 2,
    y: (top + bottom - h) / 2,
    fits: bottom - top >= 4 * h && right - left >= w + 96,
    where: 'inside',
  };
  const above: Spot = { x: clampX(left), y: top - gap - h, fits: top - gap - h >= inset + 8, where: 'above' };
  const others: Spot[] = [
    { x: right + gap, y: clampY(top), fits: fitsX(right + gap), where: 'right' },
    { x: clampX(left), y: bottom + gap, fits: bottom + gap + h <= height - 8, where: 'below' },
    { x: left - gap - w, y: clampY(top), fits: fitsX(left - gap - w), where: 'left' },
  ];
  const fallback: Spot = { x: (width - w) / 2, y: height - h - 24, fits: true, where: 'bottom' };
  const spot = above.fits ? above : inside.fits ? inside : (others.find((c) => c.fits) ?? fallback);
  return {
    x: spot.x,
    y: spot.y,
    width: w,
    height: h,
    maxWidth,
    center: { x: spot.x + w / 2, y: spot.y + h / 2 },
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
    `position:absolute; padding:8px 16px; font:600 20px/28px ${font}; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.3);` +
    ` max-width:${spot.maxWidth}px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; background:${palette.caption}; color:#111827;`;
  return `<div class="${riseClass}" style="${style} left:${spot.x}px; top:${spot.y}px">${escapeHtml(caption)}</div>`;
}

/**
 * Linux runners may have no sans-serif system font. Use the site's own (already loaded) font first; overlays live in
 * the page, so its @font-face rules apply. Read per caption, as the page may have navigated since.
 */
async function captionFont(stage: Stage): Promise<string> {
  const site = await stage.page
    .evaluate(() => getComputedStyle(document.body).fontFamily)
    .then((font) => (font ? `${font.replace(/"/g, "'")}, ` : ''))
    .catch(() => '');
  return site + stage.settings.font;
}

/** Shows the caption next to the boxes, fading in and out within `ms`. Doesn't wait. */
export async function showCaption(
  stage: Stage,
  caption: string,
  boxes: Box[],
  colors: Palette,
  ms: number,
): Promise<void> {
  const spot = captionPlacement(caption.length, boxes, await stage.viewport(), await stage.topInset());
  const font = await captionFont(stage);
  const id = stage.nextId('fade');
  const html = captionHtml(caption, spot, colors, font, `${id}-rise`);
  const overlay = await stage.show(fadedHtml(id, html, ms, stage.settings.fadeMs));
  stage.removeAfter(overlay, ms);
}
