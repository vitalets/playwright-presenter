/** The `alert` dialog: its message and OK. */

import type { DialogSpec } from './common.js';
import { clickToAnswer, pageSays } from './js-dialog.js';
import { pressButton, withPanel } from './panel.js';

export type AlertDialog = { type: 'alert'; message: string };

export const alert: DialogSpec<AlertDialog> = {
  fields: { message: 'string' },
  example: (message) => `{ type: 'alert', message: ${JSON.stringify(message)} }`,
  click: (presenterPage, visible, caption, dialog) =>
    clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const content = { title: await pageSays(presenterPage), message: dialog.message, buttons: ['OK'] };
      await withPanel(presenterPage, content, (panel) => pressButton(presenterPage, panel, 'primary'));
    }),
};
