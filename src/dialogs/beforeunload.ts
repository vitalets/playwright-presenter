/** The `beforeunload` dialog, on leaving a page with unsaved changes: "Leave site?", Cancel and Leave. */

import type { DialogSpec } from './common.js';
import { clickToAnswer } from './js-dialog.js';
import { pressButton, withPanel } from './panel.js';

/** `accept` leaves the page, otherwise it stays. Browsers show their own message, so none is declared. */
export type BeforeunloadDialog = { type: 'beforeunload'; accept: boolean };

const CONTENT = { title: 'Leave site?', message: 'Changes you made may not be saved.', buttons: ['Cancel', 'Leave'] };

export const beforeunload: DialogSpec<BeforeunloadDialog> = {
  fields: { accept: 'boolean' },
  example: () => "{ type: 'beforeunload', accept: true }",
  click: (presenterPage, visible, caption, dialog) =>
    clickToAnswer(presenterPage, visible, caption, dialog, () =>
      withPanel(presenterPage, CONTENT, (panel) =>
        pressButton(presenterPage, panel, dialog.accept ? 'primary' : 'cancel'),
      ),
    ),
};
