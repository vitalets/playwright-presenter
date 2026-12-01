/** The hand pointer (`Cursor`), and the overlay HTML drawing it. */

import type { Locator } from 'playwright-core';
import { holdTime, showCaption } from './caption.js';
import type { PresenterPage } from './presenter-page.js';
import { scrollTo } from './scrolling.js';
import type { Overlay, Point } from './types.js';
import { disposeOverlay } from './utils.js';

/** Fingertip of the hand, relative to the top left corner of the SVG. */
export const HAND_HOTSPOT = [12, 3] as const;

/**
 * Pointing-hand cursor, drawn here so it needs no icon library. Playwright's overlay stylesheet collapses every `svg`
 * to zero height, so it needs an inline `position:static; width; height`.
 */
export const HAND_SVG =
  '<svg style="position:static; width:30px; height:30px; overflow:visible" viewBox="0 0 24 24" fill="white" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4a1.5 1.5 0 0 1 3 0v6.3a1.5 1.5 0 0 1 3 .2a1.5 1.5 0 0 1 3 .3a1.5 1.5 0 0 1 3 .5V16c0 3.5-2.5 6-6 6h-2.2c-1.9 0-3.2-.7-4.4-1.9L3.9 16.1a1.4 1.4 0 0 1 2-2L8.5 16.5Z"/><path d="M11.5 10.3V13M14.5 10.5V13M17.5 10.8V13"/></svg>';

/** The hand pointer with its fingertip at (x, y), with an optional CSS `animation` declaration. */
export function cursorHtml(x: number, y: number, animation = ''): string {
  return `<div style="position:absolute; left:${x - HAND_HOTSPOT[0]}px; top:${y - HAND_HOTSPOT[1]}px; ${animation}">${HAND_SVG}</div>`;
}

/** The hand moving from `from` to `to` over `ms`, with ease-in-out timing. */
export function moveHtml(id: string, from: Point, to: Point, ms: number): string {
  return (
    `<style>@keyframes ${id} { from { transform: translate(${from.x - to.x}px, ${from.y - to.y}px); } to { transform: none; } }</style>` +
    cursorHtml(to.x, to.y, `animation: ${id} ${ms}ms cubic-bezier(.5, 0, .3, 1) both;`)
  );
}

/** A ripple growing and fading out around (x, y) over 800ms. */
export function rippleHtml(id: string, x: number, y: number, color: string): string {
  return (
    `<style>@keyframes ${id} { from { transform: scale(.2); opacity: .9; } to { transform: scale(1); opacity: 0; } }</style>` +
    `<div style="position:absolute; left:${x - 28}px; top:${y - 28}px; width:56px; height:56px; border-radius:50%; background:${color}; animation:${id} 800ms ease-out both"></div>`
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
    this.#overlay = await presenterPage.show(cursorHtml(this.#x, this.#y));
  }

  /** Removes the pointer from the screen; the next `show()` brings it back. */
  async hide(): Promise<void> {
    const overlay = this.#overlay;
    this.#overlay = null;
    await disposeOverlay(overlay);
  }

  /** Draws the pointer at (x, y) right away, replacing the one on screen, if any. */
  async drawAt(x: number, y: number): Promise<void> {
    const previous = this.#overlay;
    this.#overlay = await this.#presenterPage.show(cursorHtml(x, y));
    this.#setPosition(x, y);
    await disposeOverlay(previous);
  }

  async moveTo(x: number, y: number): Promise<void> {
    const presenterPage = this.#presenterPage;
    const { options } = presenterPage;
    await this.show();
    const from = { x: this.#x, y: this.#y };
    const moving = await presenterPage.show(moveHtml(presenterPage.nextId('move'), from, { x, y }, options.moveMs));
    await disposeOverlay(this.#overlay);
    await presenterPage.wait(options.moveMs);
    this.#overlay = await presenterPage.show(cursorHtml(x, y));
    await disposeOverlay(moving);
    this.#setPosition(x, y);
  }

  async click(visible: Locator, caption?: string): Promise<string> {
    const presenterPage = this.#presenterPage;
    const { options } = presenterPage;
    await this.show();
    await presenterPage.pauseAtStart();
    await this.#pointAt(visible, 'click', caption);
    const ripple = await presenterPage.show(
      rippleHtml(presenterPage.nextId('ripple'), this.#x, this.#y, options.ripple ?? options.highlight.caption),
    );
    presenterPage.removeAfter(ripple, 850);
    await presenterPage.wait(200);
    await visible.click();
    await presenterPage.wait(900);
    return 'Clicked.';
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
    await visible.pressSequentially(text, { delay: 100 });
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
    await scrollTo(presenterPage, visible, method);
    const box = await visible.boundingBox();
    if (!box) throw new Error(`${method}: ${visible.toString()} has no bounding box`);
    await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
    await presenterPage.wait(300);
    if (!caption) return;
    const holdMs = holdTime(caption);
    await showCaption(presenterPage, caption, [box], presenterPage.options.highlight, holdMs);
    await presenterPage.wait(holdMs);
  }
}
