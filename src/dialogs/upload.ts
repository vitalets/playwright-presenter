/**
 * The file chooser: the click catches it (no native one shows), the drawn picker shows the pointer picking the files
 * and pressing Open, then the files are set on the chooser.
 */

import type { FileChooser } from 'playwright-core';
import { baseName, escapeHtml, truncateMiddle } from '../utils.js';
import { clickFor, type DialogSpec } from './common.js';
import { buttonHtml, type Panel, press, pressButton, rowHtml, textStyle, withPanel } from './panel.js';

/** The files to set on the chooser, as absolute paths. */
export type UploadDialog = { type: 'upload'; files: string | string[] };

/** A document icon: a white page with a folded corner and text lines. Overlays collapse an `svg` without a size. */
const FILE_ICON =
  '<svg style="position:static; width:26px; height:30px; flex:none" viewBox="0 0 22 26" fill="none" stroke="#8e918f" stroke-width="1.2" stroke-linejoin="round"><path d="M2 1.5h12l6 6v17H2z" fill="#fff"/><path d="M14 1.5v6h6" fill="#e8eaed"/><path d="M5 11h12M5 14h12M5 17h12M5 20h9" stroke="#c4c7c5"/></svg>';

/** The most chars of a file name a row shows: a longer name is cut in the middle, keeping its extension. */
const MAX_NAME_LENGTH = 40;

/** A file row: the icon and the file name, clipped at the row's end if a name of wide chars still overflows. */
const fileRowHtml = (file: string) =>
  `${FILE_ICON}<span style="white-space:pre; overflow:hidden">${escapeHtml(truncateMiddle(baseName(file), MAX_NAME_LENGTH))}</span>`;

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
      // Lets the click's ripple play out before the picker covers it.
      await presenterPage.wait(800);
      const title = files.length > 1 ? 'Choose files' : 'Choose a file';
      await withPanel(
        presenterPage,
        { title, rows: files.map(fileRowHtml), buttons: ['Cancel', 'Open'], primaryDisabled: true },
        async (panel) => {
          const open = panel.buttons.at(-1);
          for (const [i, row] of panel.rows.entries()) {
            // Picking the first file enables Open.
            const enable =
              i === 0 && open
                ? `<div style="${textStyle(panel.font)}">${buttonHtml(open, 'Open', 'primary')}</div>`
                : '';
            await press(presenterPage, panel, row, selectedHtml(panel, i, files[i] ?? '') + enable);
            await presenterPage.wait(500);
          }
          await pressButton(presenterPage, panel, 'primary');
        },
      );
      await presenterPage.cursor.syncMouse();
    }
    await chooser.setFiles(files);
    if (presenterPage.enabled) await presenterPage.wait(900);
    return files.length === 1
      ? `Clicked, uploaded ${baseName(files[0] ?? '')}.`
      : `Clicked, uploaded ${files.length} files.`;
  },
};
