/** The hand pointer, and the helpers acting through it: click (with a ripple), hover and fill. */

import type { Locator } from 'playwright-core';
import { holdTime, showCaption } from './caption.js';
import type { PresenterPage } from './presenter-page.js';
import { scrollTo } from './scrolling.js';
import type { Point } from './types.js';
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

/** Shows the pointer at `at`, kept inside the viewport, or at its center, unless it's already on screen. */
export async function showPointer(presenterPage: PresenterPage, at?: Point): Promise<void> {
  const { cursor } = presenterPage;
  if (cursor.overlay || presenterPage.disposed) return;
  const { width, height } = await presenterPage.viewport();
  if (at) Object.assign(cursor, { x: Math.min(Math.max(at.x, 0), width), y: Math.min(Math.max(at.y, 0), height) });
  else Object.assign(cursor, { x: width / 2, y: height / 2 });
  cursor.overlay = await presenterPage.show(cursorHtml(cursor.x, cursor.y));
}

export async function moveTo(presenterPage: PresenterPage, x: number, y: number): Promise<void> {
  const { cursor, options } = presenterPage;
  await showPointer(presenterPage);
  const moving = await presenterPage.show(moveHtml(presenterPage.nextId('move'), cursor, { x, y }, options.moveMs));
  await disposeOverlay(cursor.overlay);
  await presenterPage.wait(options.moveMs);
  cursor.overlay = await presenterPage.show(cursorHtml(x, y));
  await disposeOverlay(moving);
  Object.assign(cursor, { x, y });
}

/**
 * Moves the pointer to the element. With a caption, shows it next to the element and waits until it has been read
 * and faded out, so it isn't left in a stale spot when the action changes the layout.
 */
async function pointAt(presenterPage: PresenterPage, visible: Locator, method: string, caption?: string) {
  await scrollTo(presenterPage, visible, method);
  const box = await visible.boundingBox();
  if (!box) throw new Error(`${method}: ${visible.toString()} has no bounding box`);
  await moveTo(presenterPage, box.x + box.width / 2, box.y + box.height / 2);
  await presenterPage.wait(300);
  if (!caption) return;
  const holdMs = holdTime(caption);
  await showCaption(presenterPage, caption, [box], presenterPage.options.highlight, holdMs);
  await presenterPage.wait(holdMs);
}

export async function click(presenterPage: PresenterPage, visible: Locator, caption?: string): Promise<string> {
  const { cursor, options } = presenterPage;
  await showPointer(presenterPage);
  await presenterPage.pauseAtStart();
  await pointAt(presenterPage, visible, 'click', caption);
  const ripple = await presenterPage.show(
    rippleHtml(presenterPage.nextId('ripple'), cursor.x, cursor.y, options.ripple ?? options.highlight.caption),
  );
  presenterPage.removeAfter(ripple, 850);
  await presenterPage.wait(200);
  await visible.click();
  await presenterPage.wait(900);
  return 'Clicked.';
}

export async function hover(presenterPage: PresenterPage, visible: Locator, caption?: string): Promise<string> {
  await showPointer(presenterPage);
  await presenterPage.pauseAtStart();
  await pointAt(presenterPage, visible, 'hover', caption);
  await visible.hover();
  await presenterPage.wait(900);
  return 'Hovered.';
}

export async function fill(
  presenterPage: PresenterPage,
  visible: Locator,
  text: string,
  caption?: string,
): Promise<string> {
  await click(presenterPage, visible, caption);
  await visible.fill('');
  await visible.pressSequentially(text, { delay: 100 });
  await presenterPage.wait(900);
  return 'Filled.';
}
