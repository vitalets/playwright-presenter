/** What each dialog type defines, and the click that waits for the dialog it opens. */

import type { Locator } from 'playwright-core';
import type { PresenterPage } from '../presenter-page.js';

/** How long a click with a declared dialog waits for it to open, ms. */
const DIALOG_TIMEOUT = 5000;

/** The type of a field's value, as written in errors. */
export type FieldType = 'string' | 'boolean' | 'string | string[]';

/** A dialog type: its fields, how it's declared, and the click that opens and answers it. */
export type DialogSpec<D> = {
  /** The fields besides `type`. */
  fields: Record<string, FieldType>;
  /** The declaration's shape, when it isn't just the fields (e.g. a union). */
  shape?: string;
  /** A declaration of a dialog of this type that opened with the message, for the error telling to declare it. */
  example(message: string): string;
  /** Clicks the trigger, then answers the dialog it opens as declared, drawing it for viewers. */
  click(presenterPage: PresenterPage, visible: Locator, caption: string | undefined, dialog: D): Promise<string>;
};

/**
 * Clicks the trigger with a one-off listener for the event the click should cause, so the guard leaves the event to
 * the caller, and returns it with the click. A dialog blocks the click until it's answered, so the caller awaits
 * the click after answering.
 */
export async function clickFor<T>(
  presenterPage: PresenterPage,
  event: 'filechooser' | 'dialog',
  visible: Locator,
  noEvent: string,
): Promise<{ opened: T; clicked: Promise<void> }> {
  const waiting = presenterPage.page.waitForEvent(event as 'dialog', { timeout: DIALOG_TIMEOUT });
  const clicked = visible.click();
  clicked.catch(() => {});
  const opened = await waiting.catch(async (error: unknown) => {
    await clicked;
    throw new Error(`click: clicking ${visible.toString()} ${noEvent} within ${DIALOG_TIMEOUT / 1000}s`, {
      cause: error,
    });
  });
  return { opened: opened as T, clicked };
}
