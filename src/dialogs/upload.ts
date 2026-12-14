/**
 * The file chooser: the click catches it (no native one shows), the drawn picker shows the pointer picking the files
 * and pressing Open, then the files are set on the chooser.
 */

import type { FileChooser } from 'playwright-core';
import { baseName, escapeHtml } from '../utils.js';
import { clickFor, type DialogSpec } from './common.js';
import { type Box, position, press, pressButton, withPanel } from './panel.js';

/** The files to set on the chooser, as absolute paths. */
export type UploadDialog = { type: 'upload'; files: string | string[] };

/** A document icon. Playwright's overlay stylesheet collapses every `svg`, so it needs an inline size. */
const FILE_ICON =
  '<svg style="position:static; width:28px; height:28px; flex:none" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.8" stroke-linejoin="round"><path d="M6 2.5h8l4.5 4.5v14.5h-12.5z"/><path d="M14 2.5V7h4.5"/></svg>';

/** A file row: a long name loses its start, so the end with the extension shows; the marks keep its punctuation LTR. */
const fileRowHtml = (file: string) =>
  `${FILE_ICON}<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; direction:rtl; text-align:left">&lrm;${escapeHtml(baseName(file))}&lrm;</span>`;

/** The highlight of a picked row, drawn over it: tinted, so the file name shows through. */
const selectedHtml = (box: Box) =>
  `<div style="${position({ ...box, y: box.y + 3, height: box.height - 6 })} background:rgba(37,99,235,.18); border:2px solid #2563eb; border-radius:8px"></div>`;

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
        { title, rows: files.map(fileRowHtml), buttons: ['Cancel', 'Open'] },
        async (panel) => {
          for (const row of panel.rows) {
            await press(presenterPage, panel, row, selectedHtml(row));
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
