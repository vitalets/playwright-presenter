/** Captions: where they go, how they look, and how long they stay on screen. */

import type { PresenterPage } from './presenter-page.js';
import type { Box, Palette, Point, Size } from './types.js';
import { escapeHtml } from './utils.js';

/** Room kept above highlighted elements for a one-line caption. */
export const CAPTION_ROOM = 72;
/** Height of a one-line caption pill (28px line height plus vertical padding). */
const CAPTION_HEIGHT = 44;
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

/** Room to keep above a target for a caption of this size, or none without a caption. */
export function captionRoom(size: Size | undefined): number {
  return size ? size.height + CAPTION_ROOM - CAPTION_HEIGHT : 0;
}

/** Widest a caption gets in a viewport this wide; longer captions wrap onto more lines. */
function captionMaxWidth(viewportWidth: number): number {
  return Math.min(640, viewportWidth - 32);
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
 * Places a caption of the measured `size` (see `measureCaption`). Large visible highlights try inside first. Other
 * highlights try above, right, below, and left before inside. Inside requires both edge clearance and a small caption
 * relative to the visible highlight. Pointer captions (`preferInside` false) keep their original above-first placement.
 */
export function captionPlacement(
  size: Size,
  boxes: readonly Box[],
  { width, height }: Size,
  inset: number,
  preferInside = false,
): CaptionPlacement {
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const maxWidth = captionMaxWidth(width);
  const w = Math.min(maxWidth, size.width);
  const h = size.height;
  const gap = 12;
  const clampX = (x: number, captionWidth = w) => Math.max(16, Math.min(x, width - captionWidth - 16));
  const clampY = (y: number) => Math.max(inset + 8, Math.min(y, height - h - 8));
  const fitsX = (x: number) => x >= 16 && x + w <= width - 16;
  type Spot = { x: number; y: number; fits: boolean; where: CaptionPlacement['where'] };
  const pointerInside: Spot = {
    x: (left + right - w) / 2,
    y: (top + bottom - h) / 2,
    fits: !preferInside && bottom - top >= 4 * h && right - left >= w + 96,
    where: 'inside',
  };
  const visibleLeft = Math.max(left, 0);
  const visibleRight = Math.min(right, width);
  const visibleTop = Math.max(top, inset);
  const visibleBottom = Math.min(bottom, height);
  const visibleWidth = visibleRight - visibleLeft;
  const visibleHeight = visibleBottom - visibleTop;
  const horizontalClearance = (visibleWidth - w) / 2;
  const verticalClearance = (visibleHeight - h) / 2;
  const highlightInside: Spot = {
    x: visibleLeft + horizontalClearance,
    y: visibleTop + verticalClearance,
    fits:
      preferInside &&
      Math.min(horizontalClearance, verticalClearance) >= MIN_INSIDE_CLEARANCE &&
      Math.max(horizontalClearance, verticalClearance) >= LARGE_INSIDE_CLEARANCE &&
      w * h < visibleWidth * visibleHeight * MAX_INSIDE_AREA_SHARE,
    where: 'inside',
  };
  const aboveLeft =
    preferInside && visibleWidth >= w * ABOVE_CENTER_WIDTH_RATIO ? visibleLeft + horizontalClearance : left;
  const above: Spot = {
    x: clampX(aboveLeft, w),
    y: top - gap - h,
    fits: top - gap - h >= inset + 8,
    where: 'above',
  };
  const leftX = left - gap - w;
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

/** Styles of the caption pill, shared by measuring and drawing it. Long captions wrap onto balanced lines. */
function captionStyle(font: string): string {
  return (
    `box-sizing:border-box; padding:8px ${CAPTION_HORIZONTAL_PADDING / 2}px; font:600 20px/28px ${font};` +
    ' white-space:normal; overflow-wrap:anywhere; text-wrap:balance;'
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
    `position:absolute; ${captionStyle(font)} border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.3);` +
    ` width:${spot.width}px; max-width:${spot.maxWidth}px; background:${palette.caption}; color:#111827;`;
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

/** A caption measured in its rendered font, with the font to draw it in. */
export type MeasuredCaption = { font: string; size: Size };

/**
 * Measures the caption pill as it will render: wrapped at the widest a caption gets, then shrunk to its widest line,
 * so a wrapped caption doesn't leave empty space on the right. Rendered in a hidden shadow root, so page styles don't
 * apply, as they don't to overlays.
 */
export async function measureCaption(presenterPage: PresenterPage, caption: string): Promise<MeasuredCaption> {
  const font = await captionFont(presenterPage);
  const { width } = await presenterPage.viewport();
  const size = await presenterPage.page.evaluate(
    ({ caption, style, maxWidth }) => {
      const host = document.createElement('div');
      host.style.cssText = `all:initial; position:fixed; left:0; top:0; width:${innerWidth}px; visibility:hidden;`;
      const pill = document.createElement('div');
      pill.style.cssText = `${style} position:absolute; left:0; top:0; max-width:${maxWidth}px;`;
      pill.textContent = caption;
      host.attachShadow({ mode: 'open' }).append(pill);
      document.documentElement.append(host);
      try {
        const range = document.createRange();
        range.selectNodeContents(pill);
        const lines = [...range.getClientRects()];
        const { paddingLeft, paddingRight } = getComputedStyle(pill);
        const textWidth = Math.max(...lines.map((r) => r.right)) - Math.min(...lines.map((r) => r.left));
        // One extra pixel, so rounding doesn't wrap the widest line again.
        const width = Math.ceil(textWidth + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 1;
        return { width: Math.min(width, maxWidth), height: pill.getBoundingClientRect().height };
      } finally {
        host.remove();
      }
    },
    { caption, style: captionStyle(font), maxWidth: captionMaxWidth(width) },
  );
  return { font, size };
}

/**
 * Shows the caption, fading in and out within `ms` at speed 1 (paced by `PresenterPage.ms`). Doesn't wait. Measures
 * it unless `measured` is given.
 */
export async function showCaption(
  presenterPage: PresenterPage,
  caption: string,
  boxes: Box[],
  colors: Palette,
  ms: number,
  preferInside = false,
  measured?: MeasuredCaption,
): Promise<void> {
  const { font, size } = measured ?? (await measureCaption(presenterPage, caption));
  const spot = captionPlacement(
    size,
    boxes,
    await presenterPage.viewport(),
    await presenterPage.topInset(),
    preferInside,
  );
  const id = presenterPage.nextId('fade');
  const html = captionHtml(caption, spot, colors, font, `${id}-rise`);
  const fadeMs = presenterPage.ms(presenterPage.options.fadeMs);
  const overlay = await presenterPage.show(fadedHtml(id, html, presenterPage.ms(ms), fadeMs));
  presenterPage.removeAfter(overlay, ms);
}
