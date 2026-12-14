/** The `confirm` dialog: its message, Cancel and OK. */

import type { DialogSpec } from './common.js';
import { clickToAnswer, pageSays } from './js-dialog.js';
import { pressButton, withPanel } from './panel.js';

/** `accept` presses OK, otherwise Cancel. */
export type ConfirmDialog = { type: 'confirm'; message: string; accept: boolean };

export const confirm: DialogSpec<ConfirmDialog> = {
  fields: { message: 'string', accept: 'boolean' },
  example: (message) => `{ type: 'confirm', message: ${JSON.stringify(message)}, accept: true }`,
  click: (presenterPage, visible, caption, dialog) =>
    clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const content = { title: await pageSays(presenterPage), message: dialog.message, buttons: ['Cancel', 'OK'] };
      await withPanel(presenterPage, content, (panel) =>
        pressButton(presenterPage, panel, dialog.accept ? 'primary' : 'cancel'),
      );
    }),
};
