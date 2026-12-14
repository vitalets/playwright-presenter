/**
 * The panel the drawn dialogs share, so viewers see what a click opens and how it's answered: the file chooser and JS
 * dialogs never show in a recording. It's bigger and simpler than the browser's: a title, the message, a text field
 * or rows (e.g. files), and buttons the pointer presses.
 */

import { captionFont } from '../caption.js';
import { PRESS_DOWN_MS } from '../cursor.js';
import type { PresenterPage } from '../presenter-page.js';
import type { Overlay, Point, Size } from '../types.js';
import { disposeOverlay, escapeHtml } from '../utils.js';

export type Box = { x: number; y: number; width: number; height: number };

/** What a panel shows, top to bottom: `rows` are the html of each row. The last button is the primary one. */
export type Content = { title: string; message?: string; field?: boolean; rows?: string[]; buttons: string[] };

export type Layout = { panel: Box; message?: Box; field?: Box; rows: Box[]; buttons: Box[] };

/** What `withPanel` gives its action: the layout, the font, and `show()`, which removes the overlay with the panel. */
export type Panel = Layout & { font: string; show(html: string): Promise<Overlay> };

const FONT_SIZE = 22;
const LINE_HEIGHT = 29;
const MAX_LINES = 6;
const PADDING = 24;
const TITLE_HEIGHT = 56;
const GAP = 16;
const FIELD_HEIGHT = 56;
const BUTTONS_HEIGHT = 80;
const BUTTON = { width: 120, height: 48 };
/** Wider lines are hard to read. */
const MAX_WIDTH = 560;

/** Lines the text takes in the width, estimated from an average character width: overlays can't be measured. */
function lineCount(text: string, width: number): number {
  const perLine = Math.max(1, Math.floor(width / (FONT_SIZE * 0.55)));
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return Math.min(lines, MAX_LINES);
}

/** Centers the panel in the viewport, 60% of it wide up to `MAX_WIDTH`, with rows that fit its height. */
function layout(viewport: Size, content: Content): Layout {
  const width = Math.min(Math.max(viewport.width * 0.6, 360), MAX_WIDTH, viewport.width - 32);
  const inner = width - 2 * PADDING;
  const messageHeight = content.message ? lineCount(content.message, inner) * LINE_HEIGHT + GAP : 0;
  const fieldHeight = content.field ? FIELD_HEIGHT + GAP : 0;
  const count = content.rows?.length ?? 0;
  const fixed = 2 * PADDING + TITLE_HEIGHT + messageHeight + fieldHeight + BUTTONS_HEIGHT;
  const rowHeight = count ? Math.max(32, Math.min(64, (viewport.height - 32 - fixed) / count)) : 0;
  const height = fixed + count * rowHeight;
  const panel = { x: (viewport.width - width) / 2, y: Math.max(16, (viewport.height - height) / 2), width, height };
  const x = panel.x + PADDING;
  let y = panel.y + PADDING + TITLE_HEIGHT;
  const result: Layout = { panel, rows: [], buttons: [] };
  if (content.message) {
    result.message = { x, y, width: inner, height: messageHeight - GAP };
    y += messageHeight;
  }
  if (content.field) {
    result.field = { x, y, width: inner, height: FIELD_HEIGHT };
    y += fieldHeight;
  }
  for (let i = 0; i < count; i++) result.rows.push({ x, y: y + i * rowHeight, width: inner, height: rowHeight });
  const buttonY = panel.y + height - PADDING - BUTTON.height;
  const right = panel.x + width - PADDING;
  result.buttons = content.buttons.map((_, i, all) => ({
    x: right - (all.length - i) * BUTTON.width - (all.length - 1 - i) * GAP,
    y: buttonY,
    ...BUTTON,
  }));
  return result;
}

const center = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** CSS placing an element on the box. */
export const position = (box: Box) =>
  `position:absolute; left:${box.x}px; top:${box.y}px; width:${box.width}px; height:${box.height}px; box-sizing:border-box;`;

function panelHtml(id: string, boxes: Layout, content: Content, font: string): string {
  const { panel, message, field, rows, buttons } = boxes;
  const button = (box: Box, label: string, primary: boolean) =>
    `<div style="${position(box)} display:flex; align-items:center; justify-content:center; border-radius:10px; font-weight:600;` +
    (primary ? ' background:#2563eb; color:#fff;' : ' border:2px solid #d1d5db; color:#374151;') +
    `">${escapeHtml(label)}</div>`;
  const row = (box: Box, html: string) =>
    `<div style="${position(box)} display:flex; align-items:center; gap:14px; padding:0 14px; border-bottom:1px solid #e5e7eb;">${html}</div>`;
  return (
    `<style>@keyframes ${id} { from { opacity: 0; } }</style>` +
    `<div style="position:absolute; inset:0; font:500 ${FONT_SIZE}px/${LINE_HEIGHT}px ${font}; color:#111827; animation:${id} 200ms ease-out">` +
    `<div style="position:absolute; inset:0; background:rgba(0,0,0,.4)"></div>` +
    `<div style="${position(panel)} background:#fff; border-radius:16px; box-shadow:0 16px 48px rgba(0,0,0,.4)"></div>` +
    `<div style="position:absolute; left:${panel.x + PADDING}px; top:${panel.y + PADDING}px; width:${panel.width - 2 * PADDING}px; font-size:26px; line-height:32px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${escapeHtml(content.title)}</div>` +
    (message
      ? `<div style="${position(message)} white-space:pre-wrap; overflow-wrap:anywhere; overflow:hidden">${escapeHtml(content.message ?? '')}</div>`
      : '') +
    (field ? fieldHtml(field, '', false, font) : '') +
    rows.map((box, i) => row(box, content.rows?.[i] ?? '')).join('') +
    buttons.map((box, i) => button(box, content.buttons[i] ?? '', i === buttons.length - 1)).join('') +
    `</div>`
  );
}

/** The text field with the text typed so far; focused, it has a blue border and a caret. */
export function fieldHtml(box: Box, text: string, focused: boolean, font: string): string {
  const caret = focused ? '<span style="display:inline-block; width:2px; height:28px; background:#111827"></span>' : '';
  return (
    `<div style="${position(box)} display:flex; align-items:center; padding:0 14px; font:500 ${FONT_SIZE}px/${LINE_HEIGHT}px ${font}; color:#111827; background:#fff; border-radius:8px; white-space:pre; overflow:hidden;` +
    (focused ? ' border:2px solid #2563eb;' : ' border:2px solid #9ca3af;') +
    `">${escapeHtml(text)}${caret}</div>`
  );
}

/**
 * Shows the panel, runs `act` on it, then removes it with the overlays `act` showed. Overlays stack in the order
 * they're shown, so the pointer is redrawn over the panel, and an overlay `act` shows goes before the press or redraw
 * that keeps the pointer on top.
 */
export async function withPanel(
  presenterPage: PresenterPage,
  content: Content,
  act: (panel: Panel) => Promise<void>,
): Promise<void> {
  const { cursor } = presenterPage;
  const boxes = layout(await presenterPage.viewport(), content);
  const font = await captionFont(presenterPage);
  const overlays: Overlay[] = [];
  const show = async (html: string) => {
    const overlay = await presenterPage.show(html);
    overlays.push(overlay);
    return overlay;
  };
  try {
    await show(panelHtml(presenterPage.nextId('dialog'), boxes, content, font));
    const at = cursor.position;
    if (at) await cursor.drawAt(at.x, at.y);
    // Gives viewers time to read the dialog before the pointer answers it.
    await presenterPage.wait(1500);
    await act({ ...boxes, font, show });
  } finally {
    await Promise.all(overlays.map(disposeOverlay));
  }
}

/**
 * Moves the pointer to the box and presses it. `pressed` is html that shows when the press goes down (e.g. a row
 * getting selected): shown before the press, so the pointer stays on top, it's hidden until then.
 */
export async function press(presenterPage: PresenterPage, panel: Panel, box: Box, pressed?: string): Promise<void> {
  const { x, y } = center(box);
  await presenterPage.cursor.moveTo(x, y);
  await presenterPage.wait(200);
  if (pressed) {
    const id = presenterPage.nextId('pressed');
    await panel.show(
      `<style>@keyframes ${id} { to { visibility: visible; } }</style>` +
        `<div style="visibility:hidden; animation:${id} 0s ${PRESS_DOWN_MS}ms forwards">${pressed}</div>`,
    );
  }
  await presenterPage.cursor.tap();
}

/** Presses the button: the last one is the primary (e.g. OK), the first one Cancel. */
export async function pressButton(presenterPage: PresenterPage, panel: Panel, which: 'primary' | 'cancel') {
  const button = which === 'primary' ? panel.buttons.at(-1) : panel.buttons[0];
  await press(presenterPage, panel, button as Box);
  await presenterPage.wait(400);
}
