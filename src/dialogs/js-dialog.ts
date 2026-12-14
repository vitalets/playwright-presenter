/**
 * Answering a JS dialog (`alert`, `confirm`, `prompt`, `beforeunload`): the drawn one shows the pointer answering it,
 * then the click opens the real one, which is answered the same way. The drawn one comes first: an overlay can't be
 * drawn while a real dialog is open.
 */

import type { Dialog, Locator } from 'playwright-core';
import type { PresenterPage } from '../presenter-page.js';
import type { AlertDialog } from './alert.js';
import type { BeforeunloadDialog } from './beforeunload.js';
import { clickFor } from './common.js';
import type { ConfirmDialog } from './confirm.js';
import type { PromptDialog } from './prompt.js';

export type JsDialog = AlertDialog | ConfirmDialog | PromptDialog | BeforeunloadDialog;

/** The title of the page's own dialogs: "<host> says", like browsers write it. */
export async function pageSays(presenterPage: PresenterPage): Promise<string> {
  const host = await presenterPage.page.evaluate(() => location.host);
  return host ? `${host} says` : 'This page says';
}

/**
 * Draws the dialog with `draw`, then clicks the trigger and answers the real dialog as declared. Fails when the real
 * dialog isn't the declared one; it's dismissed then.
 */
export async function clickToAnswer<D extends JsDialog>(
  presenterPage: PresenterPage,
  visible: Locator,
  caption: string | undefined,
  expected: D,
  draw: (presenterPage: PresenterPage, dialog: D) => Promise<void>,
): Promise<string> {
  if (presenterPage.enabled) {
    await presenterPage.cursor.press(visible, 'click', caption);
    // Lets the click's ripple play out before the dialog covers it.
    await presenterPage.wait(800);
    await draw(presenterPage, expected);
  }
  const { opened: dialog, clicked } = await clickFor<Dialog>(
    presenterPage,
    'dialog',
    visible,
    `opened no "${expected.type}" dialog`,
  );
  const problem =
    dialog.type() !== expected.type
      ? `expected ${expected.type === 'alert' ? 'an' : 'a'} "${expected.type}" dialog, a "${dialog.type()}" one opened: ${JSON.stringify(dialog.message())}`
      : expected.type !== 'beforeunload' && dialog.message().trim() !== expected.message.trim()
        ? `the "${expected.type}" dialog says ${JSON.stringify(dialog.message())}, expected ${JSON.stringify(expected.message)}`
        : undefined;
  const accept = !problem && (expected.type === 'alert' || expected.accept);
  if (!accept) await dialog.dismiss();
  else if (expected.type === 'prompt' && expected.accept) await dialog.accept(expected.text);
  else await dialog.accept();
  await clicked;
  if (problem) throw new Error(`click: ${problem}; it was dismissed`);
  if (presenterPage.enabled) {
    // The click left the real mouse on the trigger, away from the pointer on the drawn dialog's button.
    await presenterPage.cursor.syncMouse();
    await presenterPage.wait(900);
  }
  return `Clicked, ${accept ? 'accepted' : 'dismissed'} the "${expected.type}" dialog.`;
}
