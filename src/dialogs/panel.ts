/**
 * The panel the drawn dialogs share, so viewers see what a click opens and how it's answered: the file chooser and JS
 * dialogs never show in a recording. It looks like Chrome's, bigger and simpler: a title, the message, a text field
 * or a bordered list of rows (e.g. files), and pill buttons the pointer presses.
 */

import { PRESS_DOWN_MS } from '../cursor.js';
import type { PresenterPage } from '../presenter-page.js';
import type { Overlay, Point, Size } from '../types.js';
import { disposeOverlay, escapeHtml } from '../utils.js';

export type Box = { x: number; y: number; width: number; height: number };

/**
 * What a panel shows, top to bottom: `rows` are the html of each row, in a bordered list. The last button is the
 * primary one; with `primaryDisabled`, it starts disabled, and `act` shows `buttonHtml(…, 'primary')` to enable it.
 */
export type Content = {
  title: string;
  message?: string;
  field?: boolean;
  rows?: string[];
  buttons: string[];
  primaryDisabled?: boolean;
};

export type Layout = { panel: Box; message?: Box; field?: Box; list?: Box; rows: Box[]; buttons: Box[] };

/**
 * What `withPanel` gives its action: the layout, the font, and `show()`, which draws over the panel until the overlay
 * is disposed or the panel is removed. `settled` is how the html looks once its animations end (defaults to `html`):
 * the panel leaves showing it.
 */
export type Panel = Layout & { font: string; show(html: string, settled?: string): Promise<Overlay> };

const FONT_SIZE = 22;
const LINE_HEIGHT = 29;
const MAX_LINES = 6;
const PADDING = 24;
const TITLE_HEIGHT = 56;
const GAP = 16;
const FIELD_HEIGHT = 56;
const BUTTONS_HEIGHT = 88;
const BUTTON = { width: 120, height: 52 };
/** Space between the list's border and its rows. */
const LIST_PADDING = 6;
/** A row's space before its content, and between its items (e.g. a file's icon and name). */
export const ROW_PADDING = 12;
export const ROW_GAP = 12;
/** Chrome's dialog colors. */
const TEXT = '#1f1f1f';
const BLUE = '#0b57d0';
/** Wider lines are hard to read. */
const MAX_WIDTH = 560;
/** The file picker's panel is bigger, like a system picker: wider, and with its list it's this share of the height. */
const LIST_MAX_WIDTH = 760;
const LIST_VIEWPORT_SHARE = 0.7;

/** Lines the text takes in the width, estimated from an average character width: overlays can't be measured. */
function lineCount(text: string, width: number): number {
  const perLine = Math.max(1, Math.floor(width / (FONT_SIZE * 0.55)));
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return Math.min(lines, MAX_LINES);
}

/**
 * Centers the panel in the viewport, 60% of it wide up to `MAX_WIDTH`. With rows, it's 70% wide up to
 * `LIST_MAX_WIDTH` and 70% tall, and the list fills the height left, with its rows at the top.
 */
function layout(viewport: Size, content: Content): Layout {
  const count = content.rows?.length ?? 0;
  const width = count
    ? Math.min(Math.max(viewport.width * 0.7, 360), LIST_MAX_WIDTH, viewport.width - 32)
    : Math.min(Math.max(viewport.width * 0.6, 360), MAX_WIDTH, viewport.width - 32);
  const inner = width - 2 * PADDING;
  const messageHeight = content.message ? lineCount(content.message, inner) * LINE_HEIGHT + GAP : 0;
  const fieldHeight = content.field ? FIELD_HEIGHT + GAP : 0;
  const listChrome = count ? 2 * LIST_PADDING + GAP : 0;
  const fixed = 2 * PADDING + TITLE_HEIGHT + messageHeight + fieldHeight + listChrome + BUTTONS_HEIGHT;
  const rowHeight = count ? Math.max(32, Math.min(56, (viewport.height - 32 - fixed) / count)) : 0;
  const rowsHeight = count * rowHeight;
  const listRoom = count ? Math.max(rowsHeight, viewport.height * LIST_VIEWPORT_SHARE - fixed) : 0;
  const height = fixed + listRoom;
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
  if (count) {
    result.list = { x, y, width: inner, height: listRoom + 2 * LIST_PADDING };
    const rowWidth = inner - 2 * LIST_PADDING;
    for (let i = 0; i < count; i++)
      result.rows.push({
        x: x + LIST_PADDING,
        y: y + LIST_PADDING + i * rowHeight,
        width: rowWidth,
        height: rowHeight,
      });
  }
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

/** How long the panel takes to appear and to disappear, ms at speed 1 (see `PresenterPage.ms`). */
const SHOW_MS = 450;
const HIDE_MS = 350;

/** The pause after a press before a dialog opens or closes, so viewers see the press first, ms at speed 1. */
export const AFTER_PRESS_MS = 100;

/** Keyframes of the backdrop fading and the card fading and scaling, in when showing and out when hiding. */
function motionCss(id: string, direction: 'in' | 'out'): string {
  if (direction === 'in')
    return (
      `@keyframes ${id}-backdrop { from { opacity: 0; } }` +
      `@keyframes ${id}-card { from { opacity: 0; transform: translateY(12px) scale(.96); } }`
    );
  return (
    `@keyframes ${id}-backdrop { to { opacity: 0; } }` +
    `@keyframes ${id}-card { to { opacity: 0; transform: translateY(6px) scale(.97); } }`
  );
}

/**
 * The panel appearing (`in`) or disappearing (`out`) over `ms`. `extra` is html drawn over the card, e.g. the panel's
 * settled overlays, so the panel leaves as it was last seen.
 */
function panelHtml(
  id: string,
  ms: number,
  boxes: Layout,
  content: Content,
  font: string,
  direction: 'in' | 'out',
  extra = '',
): string {
  const { panel, message, field, list, rows, buttons } = boxes;
  const timing =
    direction === 'in' ? `${ms}ms cubic-bezier(.2, .8, .2, 1) both` : `${ms}ms cubic-bezier(.4, 0, .2, 1) both`;
  const kind = (i: number) => (i < buttons.length - 1 ? 'secondary' : content.primaryDisabled ? 'disabled' : 'primary');
  return (
    `<style>${motionCss(id, direction)}</style>` +
    `<div style="position:absolute; inset:0; ${textStyle(font)}">` +
    `<div style="position:absolute; inset:0; background:rgba(0,0,0,.4); animation:${id}-backdrop ${timing}"></div>` +
    `<div style="position:absolute; inset:0; transform-origin:${panel.x + panel.width / 2}px ${panel.y + panel.height / 2}px; animation:${id}-card ${timing}">` +
    `<div style="${position(panel)} background:#fff; border:1px solid rgba(0,0,0,.18); border-radius:20px; box-shadow:0 8px 28px rgba(0,0,0,.3)"></div>` +
    `<div style="position:absolute; left:${panel.x + PADDING}px; top:${panel.y + PADDING}px; width:${panel.width - 2 * PADDING}px; font-size:26px; line-height:32px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${escapeHtml(content.title)}</div>` +
    (message
      ? `<div style="${position(message)} white-space:pre-wrap; overflow-wrap:anywhere; overflow:hidden">${escapeHtml(content.message ?? '')}</div>`
      : '') +
    (field ? fieldHtml(field, '', false, font) : '') +
    (list ? `<div style="${position(list)} border:1px solid #c4c7c5; border-radius:8px"></div>` : '') +
    rows.map((box, i) => rowHtml(box, content.rows?.[i] ?? '')).join('') +
    buttons.map((box, i) => buttonHtml(box, content.buttons[i] ?? '', kind(i))).join('') +
    extra +
    `</div></div>`
  );
}

const BUTTON_COLORS = {
  primary: `background:${BLUE}; color:#fff;`,
  secondary: 'background:#d3e3fd; color:#041e49;',
  disabled: 'background:#e3e3e3; color:#9a9a9a;',
};

/** The panel's text style, for overlays drawn over it: they don't inherit it. */
export const textStyle = (font: string) => `font:400 ${FONT_SIZE}px/${LINE_HEIGHT}px ${font}; color:${TEXT};`;

/** A row in the list, with the html in it. `style` is CSS added to the row, e.g. the colors of a picked row. */
export const rowHtml = (box: Box, html: string, style = '') =>
  `<div style="${position(box)} display:flex; align-items:center; gap:${ROW_GAP}px; padding:0 ${ROW_PADDING}px; ${style}">${html}</div>`;

/** A pill button like Chrome's: the primary one is solid blue, the others light blue. */
export function buttonHtml(box: Box, label: string, kind: keyof typeof BUTTON_COLORS): string {
  return (
    `<div style="${position(box)} display:flex; align-items:center; justify-content:center; border-radius:999px; font-weight:500; ${BUTTON_COLORS[kind]}">` +
    `${escapeHtml(label)}</div>`
  );
}

/** The widths of the texts in the panel's text style, measured in the page: overlays can't be measured. */
export async function textWidths(presenterPage: PresenterPage, font: string, texts: string[]): Promise<number[]> {
  return await presenterPage.page.evaluate(
    ({ font, texts }) => {
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('no canvas 2d context');
      context.font = font;
      return texts.map((text) => context.measureText(text).width);
    },
    { font: `400 ${FONT_SIZE}px ${font}`, texts },
  );
}

/** The text field with the text typed so far; focused, it has a blue border and a caret. */
export function fieldHtml(box: Box, text: string, focused: boolean, font: string): string {
  const caret = focused ? `<span style="display:inline-block; width:2px; height:28px; background:${TEXT}"></span>` : '';
  return (
    `<div style="${position(box)} display:flex; align-items:center; padding:0 14px; ${textStyle(font)} background:#fff; border-radius:8px; white-space:pre; overflow:hidden;` +
    (focused ? ` border:2px solid ${BLUE};` : ' border:1px solid #747775;') +
    `">${escapeHtml(text)}${caret}</div>`
  );
}

/**
 * Shows the panel, runs `act` on it, then fades it out with the overlays `act` showed. Overlays stack in the order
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
  // Browser dialogs are the browser's UI, so they use the system font, not the page's.
  const font = presenterPage.options.font;
  const layers = new Map<Overlay, string>();
  const show = async (html: string, settled = html): Promise<Overlay> => {
    const overlay = await presenterPage.show(html);
    layers.set(overlay, settled);
    return {
      dispose: async () => {
        layers.delete(overlay);
        await overlay.dispose();
      },
      [Symbol.asyncDispose]: () => overlay[Symbol.asyncDispose](),
    };
  };
  let base: Overlay | null = null;
  let closing: Overlay | null = null;
  try {
    base = await presenterPage.show(
      panelHtml(presenterPage.nextId('dialog'), presenterPage.ms(SHOW_MS), boxes, content, font, 'in'),
    );
    const at = cursor.position;
    if (at) await cursor.drawAt(at.x, at.y);
    // Gives viewers time to read the dialog before the pointer answers it.
    await presenterPage.wait(1500);
    await act({ ...boxes, font, show });
    // The panel leaves as one overlay with everything it showed, and a copy of the pointer so it's never covered. The
    // copy has the ripple of the press that closed it, so the pointer on top is drawn without one, not to double it.
    const end = cursor.position;
    const pointer = end ? cursor.html() : '';
    const settled = [...layers.values()].join('');
    const id = presenterPage.nextId('dialog');
    closing = await presenterPage.show(
      panelHtml(id, presenterPage.ms(HIDE_MS), boxes, content, font, 'out', settled) + pointer,
    );
    await Promise.all([base, ...layers.keys()].map(disposeOverlay));
    base = null;
    layers.clear();
    if (end) await cursor.drawAt(end.x, end.y, false);
    await presenterPage.wait(HIDE_MS);
    // The ripple may still be playing: the pointer takes it over before the copy goes.
    if (end) await cursor.drawAt(end.x, end.y);
  } finally {
    await Promise.all([base, closing, ...layers.keys()].map(disposeOverlay));
  }
}

/**
 * Moves the pointer to the box and presses it, at its center or at `at`. `pressed` is html that shows when the press
 * goes down (e.g. a row getting selected): shown before the press, so the pointer stays on top, it's hidden until then.
 */
export async function press(
  presenterPage: PresenterPage,
  panel: Panel,
  box: Box,
  pressed?: string,
  at: Point = center(box),
): Promise<void> {
  const { x, y } = at;
  await presenterPage.cursor.moveTo(x, y);
  await presenterPage.wait(200);
  if (pressed) {
    const id = presenterPage.nextId('pressed');
    await panel.show(
      `<style>@keyframes ${id} { to { visibility: visible; } }</style>` +
        `<div style="visibility:hidden; animation:${id} 0s ${presenterPage.ms(PRESS_DOWN_MS)}ms forwards">${pressed}</div>`,
      pressed,
    );
  }
  await presenterPage.cursor.tap();
}

/** Presses the button: the last one is the primary (e.g. OK), the first one Cancel. */
export async function pressButton(presenterPage: PresenterPage, panel: Panel, which: 'primary' | 'cancel') {
  const button = which === 'primary' ? panel.buttons.at(-1) : panel.buttons[0];
  await press(presenterPage, panel, button as Box);
  await presenterPage.wait(AFTER_PRESS_MS);
}
