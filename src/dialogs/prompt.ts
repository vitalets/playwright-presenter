/** The `prompt` dialog: its message, a text field the pointer types `text` into, Cancel and OK. */

import type { PresenterPage } from '../presenter-page.js';
import type { Overlay } from '../types.js';
import { disposeOverlay } from '../utils.js';
import type { DialogSpec } from './common.js';
import { clickToAnswer, pageSays } from './js-dialog.js';
import { fieldHtml, type Panel, press, pressButton, withPanel } from './panel.js';

/** `accept: true` types `text` and presses OK; `accept: false` presses Cancel. */
export type PromptDialog =
  | { type: 'prompt'; message: string; accept: true; text: string }
  | { type: 'prompt'; message: string; accept: false };

export const prompt: DialogSpec<PromptDialog> = {
  fields: { message: 'string', accept: 'boolean', text: 'string' },
  shape:
    "{ type: 'prompt', message: string, accept: true, text: string } or { type: 'prompt', message: string, accept: false }",
  example: (message) => `{ type: 'prompt', message: ${JSON.stringify(message)}, accept: true, text: '…' }`,
  click: (presenterPage, visible, caption, dialog) =>
    clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const title = await pageSays(presenterPage);
      const content = { title, message: dialog.message, field: true, buttons: ['Cancel', 'OK'] };
      await withPanel(presenterPage, content, async (panel) => {
        if (dialog.accept) await type(presenterPage, panel, dialog.text);
        await pressButton(presenterPage, panel, dialog.accept ? 'primary' : 'cancel');
      });
    }),
};

/** Presses the field, then types the text into it key by key, keeping the pointer on top. */
async function type(presenterPage: PresenterPage, panel: Panel, text: string): Promise<void> {
  const { cursor } = presenterPage;
  const field = panel.field;
  if (!field) return;
  await press(presenterPage, panel, field);
  // Lets the press's ripple play out: redrawing the pointer would cut it.
  await presenterPage.wait(800);
  let previous: Overlay | null = null;
  for (let i = 0; i <= text.length; i++) {
    const shown = await panel.show(fieldHtml(field, text.slice(0, i), true, panel.font));
    const at = cursor.position;
    if (at) await cursor.drawAt(at.x, at.y);
    await disposeOverlay(previous);
    previous = shown;
    await presenterPage.wait(100);
  }
  await presenterPage.wait(400);
}
