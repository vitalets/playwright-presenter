/** The hand pointer (`Cursor`), and the overlay HTML drawing it. */

import type { Locator } from 'playwright-core';
import { CAPTION_ROOM, captionRoom, holdTime, measureCaption, showCaption } from './caption.js';
import type { PresenterPage } from './presenter-page.js';
import { scrollTo } from './scrolling.js';
import type { Overlay, Point } from './types.js';
import { disposeOverlay } from './utils.js';

/** Fingertip of the hand in the SVG's 24×24 viewBox. */
const FINGERTIP = [10, 2.5] as const;

/** Offset of the fingertip from the top left of the rendered cursor, in CSS pixels. */
export function fingertipOffset(size: number): Point {
  return { x: (FINGERTIP[0] * size) / 24, y: (FINGERTIP[1] * size) / 24 };
}

/** Minimum empty space below the hand at the end of a highlight, in CSS pixels. */
const MIN_SPACE_BELOW_CURSOR = 12;

/** Distance from the fingertip to the bottom edge needed to fit the hand and the space below it. */
export function highlightBottomDistance(cursorSize: number): number {
  return Math.ceil(cursorSize - fingertipOffset(cursorSize).y + MIN_SPACE_BELOW_CURSOR);
}

/**
 * Time from the start of a click until the pressing hand is at its lowest, ms: the moment the ripple starts. This and
 * the other durations here are at speed 1: pass them through `PresenterPage.ms`.
 */
export const PRESS_DOWN_MS = 200;

/**
 * Time from the hand's lowest point until the real click, ms. Lets viewers see the ripple start before the page
 * reacts to the click; short enough that the UI doesn't look slow.
 */
const CLICK_DELAY_MS = 100;

/** Duration of the whole press, down and back up, ms. */
const PRESS_MS = 450;

/** Duration of the ripple, ms. */
const RIPPLE_MS = 800;

/**
 * Pointing-hand cursor, `size` px wide, drawn here so it needs no icon library. It's an SVG, so any size stays sharp.
 * Playwright's overlay stylesheet collapses every `svg` to zero height, so it needs an inline `position:static; width;
 * height`.
 */
function handSvg(size: number): string {
  return `<svg style="position:static; width:${size}px; height:${size}px; overflow:visible" viewBox="0 0 24 24" fill="white" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4a1.5 1.5 0 0 1 3 0v6.3a1.5 1.5 0 0 1 3 .2a1.5 1.5 0 0 1 3 .3a1.5 1.5 0 0 1 3 .5V16c0 3.5-2.5 6-6 6h-2.2c-1.9 0-3.2-.7-4.4-1.9L3.9 16.1a1.4 1.4 0 0 1 2-2L8.5 16.5Z"/><path d="M11.5 10.3V13M14.5 10.5V13M17.5 10.8V13"/></svg>`;
}

/**
 * The hand pointer, `size` px wide, with its fingertip at (x, y), with an optional CSS `animation` declaration.
 * Transforms are centered on the fingertip, so a scaling animation keeps it in place.
 */
export function cursorHtml(x: number, y: number, size: number, animation = ''): string {
  const { x: hx, y: hy } = fingertipOffset(size);
  return `<div style="position:absolute; left:${x - hx}px; top:${y - hy}px; transform-origin:${hx}px ${hy}px; ${animation}">${handSvg(size)}</div>`;
}

/**
 * The hand clicking at (x, y): it gently shrinks toward the fingertip and eases back, and when it's at its lowest
 * (`PRESS_DOWN_MS`), a ripple starts around the fingertip. `ms` paces the durations (`PresenterPage.ms`). `elapsedMs`
 * continues a click that started that long ago, e.g. when the pointer is redrawn over a dialog.
 */
export function clickHtml(
  id: string,
  x: number,
  y: number,
  size: number,
  color: string,
  ms: (value: number) => number,
  elapsedMs = 0,
): string {
  const down = ((PRESS_DOWN_MS / PRESS_MS) * 100).toFixed(1);
  return (
    `<style>@keyframes ${id}-press { ${down}% { transform: scale(.9); } }</style>` +
    cursorHtml(x, y, size, `animation: ${id}-press ${ms(PRESS_MS)}ms ease-in-out ${-elapsedMs}ms;`) +
    rippleHtml(`${id}-ripple`, x, y, color, ms(RIPPLE_MS), ms(PRESS_DOWN_MS) - elapsedMs)
  );
}

/** A ripple growing and fading out around (x, y) over `durationMs`, after `delayMs` (if negative, partway through). */
function rippleHtml(id: string, x: number, y: number, color: string, durationMs: number, delayMs: number): string {
  return (
    `<style>@keyframes ${id} { from { transform: scale(.2); opacity: .9; } to { transform: scale(1); opacity: 0; } }</style>` +
    `<div style="position:absolute; left:${x - 28}px; top:${y - 28}px; width:56px; height:56px; border-radius:50%; background:${color}; opacity:0; animation:${id} ${durationMs}ms ease-out ${delayMs}ms forwards"></div>`
  );
}

/** The hand moving from `from` to `to` over `ms`, with ease-in-out timing. */
export function moveHtml(id: string, from: Point, to: Point, size: number, ms: number): string {
  return (
    `<style>@keyframes ${id} { from { transform: translate(${from.x - to.x}px, ${from.y - to.y}px); } to { transform: none; } }</style>` +
    cursorHtml(to.x, to.y, size, `animation: ${id} ${ms}ms cubic-bezier(.5, 0, .3, 1) both;`)
  );
}

/**
 * The hand pointer of a presenter page, and the actions done through it: click (with a ripple), hover and fill. It's
 * always on screen once shown: each new overlay is shown before the previous one is removed, so it never flickers.
 */
export class Cursor {
  #x = 0;
  #y = 0;
  #overlay: Overlay | null = null;
  /** The last click, while its press or ripple may still be playing: redraws continue it, so it isn't cut. */
  #click: { x: number; y: number; start: number } | null = null;
  readonly #presenterPage: PresenterPage;

  constructor(presenterPage: PresenterPage) {
    this.#presenterPage = presenterPage;
  }

  /** Where the fingertip is, or `undefined` when the pointer isn't on screen. */
  get position(): Point | undefined {
    return this.#overlay ? { x: this.#x, y: this.#y } : undefined;
  }

  /** Shows the pointer at `at`, kept inside the viewport, or at its center, unless it's already on screen. */
  async show(at?: Point): Promise<void> {
    const presenterPage = this.#presenterPage;
    if (this.#overlay || presenterPage.disposed) return;
    const { width, height } = await presenterPage.viewport();
    if (at) this.#setPosition(Math.min(Math.max(at.x, 0), width), Math.min(Math.max(at.y, 0), height));
    else this.#setPosition(width / 2, height / 2);
    this.#overlay = await presenterPage.show(cursorHtml(this.#x, this.#y, presenterPage.options.cursorSize));
  }

  /** Removes the pointer from the screen; the next `show()` brings it back. */
  async hide(): Promise<void> {
    const overlay = this.#overlay;
    this.#overlay = null;
    this.#click = null;
    await disposeOverlay(overlay);
  }

  /**
   * Draws the pointer at (x, y) right away, replacing the one on screen, if any, e.g. to bring it over a dialog. A
   * click still playing goes on in the new drawing, unless `withClick` is false.
   */
  async drawAt(x: number, y: number, withClick = true): Promise<void> {
    const previous = this.#overlay;
    this.#overlay = await this.#presenterPage.show(this.#html(x, y, withClick));
    this.#setPosition(x, y);
    await disposeOverlay(previous);
  }

  /** The pointer as it's drawn now, with the click still playing, if any: for an overlay that must cover it. */
  html(): string {
    return this.#html(this.#x, this.#y, true);
  }

  #html(x: number, y: number, withClick: boolean): string {
    const presenterPage = this.#presenterPage;
    const { cursorSize } = presenterPage.options;
    const click = this.#click;
    const ms = (value: number) => presenterPage.ms(value);
    const elapsed = click ? Date.now() - click.start : Number.POSITIVE_INFINITY;
    if (!withClick || !click || elapsed >= ms(PRESS_DOWN_MS + RIPPLE_MS)) return cursorHtml(x, y, cursorSize);
    // Not `click`: an id of its own tells a continued click from a new press.
    const id = presenterPage.nextId('continued-click');
    const color = this.#rippleColor();
    if (click.x === x && click.y === y) return clickHtml(id, x, y, cursorSize, color, ms, elapsed);
    const ripple = rippleHtml(`${id}-ripple`, click.x, click.y, color, ms(RIPPLE_MS), ms(PRESS_DOWN_MS) - elapsed);
    return cursorHtml(x, y, cursorSize) + ripple;
  }

  #rippleColor(): string {
    const { options } = this.#presenterPage;
    return options.ripple ?? options.highlight.caption;
  }

  async moveTo(x: number, y: number): Promise<void> {
    const presenterPage = this.#presenterPage;
    const { options } = presenterPage;
    await this.show();
    const from = { x: this.#x, y: this.#y };
    const moving = await presenterPage.show(
      moveHtml(presenterPage.nextId('move'), from, { x, y }, options.cursorSize, presenterPage.ms(options.moveMs)),
    );
    await disposeOverlay(this.#overlay);
    this.#click = null;
    await presenterPage.wait(options.moveMs);
    this.#overlay = await presenterPage.show(cursorHtml(x, y, options.cursorSize));
    await disposeOverlay(moving);
    this.#setPosition(x, y);
  }

  /** Moves the real mouse to the pointer, so the page's hover state follows the pointer viewers see. */
  async syncMouse(): Promise<void> {
    if (this.#overlay) await this.#presenterPage.page.mouse.move(this.#x, this.#y);
  }

  /**
   * Moves the real mouse off the page, so nothing in it shows hover. For a drawn dialog: the real one would cover the
   * page, and the trigger, often a menu item that closes, would leave the mouse hovering whatever was behind it.
   */
  async parkMouse(): Promise<void> {
    await this.#presenterPage.page.mouse.move(-1, -1);
  }

  async click(visible: Locator, caption?: string): Promise<string> {
    await this.press(visible, 'click', caption);
    await visible.click();
    await this.#presenterPage.wait(900);
    return 'Clicked.';
  }

  /**
   * Moves the pointer to the element (showing the caption, if any) and presses it, without acting on the page. Returns
   * shortly after the ripple starts, when the real click should follow.
   */
  async press(visible: Locator, method: string, caption?: string): Promise<void> {
    await this.show();
    await this.#presenterPage.pauseAtStart();
    await this.#pointAt(visible, method, caption);
    await this.tap();
    await this.#presenterPage.wait(CLICK_DELAY_MS);
  }

  /** Presses where the pointer is, with a ripple, and returns when the hand is at its lowest. */
  async tap(): Promise<void> {
    const presenterPage = this.#presenterPage;
    const { options } = presenterPage;
    // The ripple is part of the pointer's overlay, so it starts in sync with the press; it's invisible once it ends.
    const previous = this.#overlay;
    this.#overlay = await presenterPage.show(
      clickHtml(presenterPage.nextId('click'), this.#x, this.#y, options.cursorSize, this.#rippleColor(), (value) =>
        presenterPage.ms(value),
      ),
    );
    this.#click = { x: this.#x, y: this.#y, start: Date.now() };
    await disposeOverlay(previous);
    await presenterPage.wait(PRESS_DOWN_MS);
  }

  async hover(visible: Locator, caption?: string): Promise<string> {
    const presenterPage = this.#presenterPage;
    await this.show();
    await presenterPage.pauseAtStart();
    await this.#pointAt(visible, 'hover', caption);
    await visible.hover();
    await presenterPage.wait(900);
    return 'Hovered.';
  }

  async fill(visible: Locator, text: string, caption?: string): Promise<string> {
    await this.click(visible, caption);
    await visible.fill('');
    await visible.pressSequentially(text, { delay: this.#presenterPage.ms(100) });
    await this.#presenterPage.wait(900);
    return 'Filled.';
  }

  #setPosition(x: number, y: number): void {
    this.#x = x;
    this.#y = y;
  }

  /**
   * Moves the pointer to the element. With a caption, shows it next to the element and waits until it has been read
   * and faded out, so it isn't left in a stale spot when the action changes the layout.
   */
  async #pointAt(visible: Locator, method: string, caption?: string): Promise<void> {
    const presenterPage = this.#presenterPage;
    const measured = caption ? await measureCaption(presenterPage, caption) : undefined;
    await scrollTo(presenterPage, visible, method, measured ? captionRoom(measured.size) : CAPTION_ROOM);
    const box = await visible.boundingBox();
    if (!box) throw new Error(`${method}: ${visible.toString()} has no bounding box`);
    await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
    // The real mouse follows, so the element shows its hover state while the pointer is on it, before the action.
    await this.syncMouse();
    await presenterPage.wait(300);
    if (!caption) return;
    const holdMs = holdTime(caption);
    await showCaption(presenterPage, caption, [box], presenterPage.options.highlight, holdMs, false, measured);
    await presenterPage.wait(holdMs);
  }
}
