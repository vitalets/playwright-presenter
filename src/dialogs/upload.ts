/**
 * The file chooser: the click catches it (no native one shows), the drawn picker shows the pointer picking the files
 * and pressing Open, then the files are set on the chooser.
 */

import type { FileChooser } from 'playwright-core';
import type { Point } from '../types.js';
import { baseName, escapeHtml, truncateMiddle } from '../utils.js';
import { clickFor, type DialogSpec } from './common.js';
import {
  type Box,
  buttonHtml,
  type Panel,
  press,
  pressButton,
  ROW_GAP,
  ROW_PADDING,
  rowHtml,
  textStyle,
  textWidths,
  withPanel,
} from './panel.js';

/** The files to set on the chooser, as absolute paths. */
export type UploadDialog = { type: 'upload'; files: string | string[] };

/** The width of the file icon, px. */
const ICON_WIDTH = 26;

/** A document icon: a white page with a folded corner and text lines. Overlays collapse an `svg` without a size. */
const FILE_ICON = `<svg style="position:static; width:${ICON_WIDTH}px; height:30px; flex:none" viewBox="0 0 22 26" fill="none" stroke="#8e918f" stroke-width="1.2" stroke-linejoin="round"><path d="M2 1.5h12l6 6v17H2z" fill="#fff"/><path d="M14 1.5v6h6" fill="#e8eaed"/><path d="M5 11h12M5 14h12M5 17h12M5 20h9" stroke="#c4c7c5"/></svg>`;

/** The most chars of a file name a row shows: a longer name is cut in the middle, keeping its extension. */
const MAX_NAME_LENGTH = 40;

/** How far inside a name the pointer must stay to go straight down to it, px. */
const NAME_MARGIN = 8;

/** The name a row shows for the file. */
const fileName = (file: string) => truncateMiddle(baseName(file), MAX_NAME_LENGTH);

/** A file row: the icon and the file name, clipped at the row's end if a name of wide chars still overflows. */
const fileRowHtml = (file: string) =>
  `${FILE_ICON}<span style="white-space:pre; overflow:hidden">${escapeHtml(fileName(file))}</span>`;

/**
 * Where the pointer picks each row, like a person would: the center of the first name, then straight down while the
 * pointer is on the next name, else to that name's center. `widths` are the names' widths.
 */
function pickPoints(rows: Box[], widths: number[]): Point[] {
  let x: number | undefined;
  return rows.map((row, i) => {
    const start = row.x + ROW_PADDING + ICON_WIDTH + ROW_GAP;
    const end = Math.min(start + (widths[i] ?? 0), row.x + row.width - ROW_PADDING);
    if (x === undefined || x < start + NAME_MARGIN || x > end - NAME_MARGIN) x = (start + end) / 2;
    return { x, y: row.y + row.height / 2 };
  });
}

/** A picked row, drawn over it: solid blue with white text, like a file picked in the system's picker. */
function selectedHtml(panel: Panel, i: number, file: string): string {
  const row = panel.rows[i];
  if (!row) return '';
  return rowHtml(row, fileRowHtml(file), `${textStyle(panel.font)} background:#2a62d6; color:#fff;`);
}

export const upload: DialogSpec<UploadDialog> = {
  fields: { files: 'string | string[]' },
  example: () => "{ type: 'upload', files }",

  async click(presenterPage, visible, caption, dialog) {
    const files = typeof dialog.files === 'string' ? [dialog.files] : dialog.files;
    if (presenterPage.enabled) await presenterPage.cursor.press(visible, 'click', caption);
    const { opened: chooser, clicked } = await clickFor<FileChooser>(
      presenterPage,
      'filechooser',
      visible,
      'opened no file chooser',
    );
    await clicked;
    if (files.length > 1 && !chooser.isMultiple())
      throw new Error(`click: the file chooser takes one file, got ${files.length}`);
    if (presenterPage.enabled) {
      await presenterPage.cursor.parkMouse();
      // Lets the click's ripple play out before the picker covers it.
      await presenterPage.wait(800);
      const title = files.length > 1 ? 'Choose files' : 'Choose a file';
      await withPanel(
        presenterPage,
        { title, rows: files.map(fileRowHtml), buttons: ['Cancel', 'Open'], primaryDisabled: true },
        async (panel) => {
          const open = panel.buttons.at(-1);
          const points = pickPoints(panel.rows, await textWidths(presenterPage, panel.font, files.map(fileName)));
          for (const [i, row] of panel.rows.entries()) {
            // Picking the first file enables Open.
            const enable =
              i === 0 && open
                ? `<div style="${textStyle(panel.font)}">${buttonHtml(open, 'Open', 'primary')}</div>`
                : '';
            await press(presenterPage, panel, row, selectedHtml(panel, i, files[i] ?? '') + enable, points[i]);
            await presenterPage.wait(500);
          }
          await pressButton(presenterPage, panel, 'primary');
        },
      );
    }
    await chooser.setFiles(files);
    if (presenterPage.enabled) await presenterPage.wait(900);
    return files.length === 1
      ? `Clicked, uploaded ${baseName(files[0] ?? '')}.`
      : `Clicked, uploaded ${files.length} files.`;
  },
};
