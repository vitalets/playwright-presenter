/**
 * The dialogs a click can declare (`click(locator, caption, { dialog })`), so the presenter draws them for viewers and
 * answers the real ones, which never show in a recording: the file chooser (`upload`), or a JS dialog.
 */

import type { Locator } from 'playwright-core';
import type { PresenterPage } from '../presenter-page.js';
import { isAbsolutePath } from '../utils.js';
import { type AlertDialog, alert } from './alert.js';
import { type BeforeunloadDialog, beforeunload } from './beforeunload.js';
import type { DialogSpec } from './common.js';
import { type ConfirmDialog, confirm } from './confirm.js';
import { type PromptDialog, prompt } from './prompt.js';
import { type UploadDialog, upload } from './upload.js';

export type Dialog = UploadDialog | AlertDialog | ConfirmDialog | PromptDialog | BeforeunloadDialog;

export type DialogType = Dialog['type'];

const SPECS: { [T in DialogType]: DialogSpec<Extract<Dialog, { type: T }>> } = {
  upload,
  alert,
  confirm,
  prompt,
  beforeunload,
};

const TYPES = Object.keys(SPECS) as DialogType[];

const isType = (type: unknown): type is DialogType => TYPES.includes(type as DialogType);

/** The spec of the type, typed for any dialog: each dialog goes only to the spec of its own type. */
const specOf = (type: DialogType) => SPECS[type] as DialogSpec<Dialog>;

/** Clicks the trigger, then answers the dialog it opens as declared, drawing it for viewers. */
export function clickWithDialog(
  presenterPage: PresenterPage,
  visible: Locator,
  caption: string | undefined,
  dialog: Dialog,
): Promise<string> {
  return specOf(dialog.type).click(presenterPage, visible, caption, dialog);
}

/** A declaration of a dialog that opened, for the error telling to declare it. */
export function dialogExample(type: string, message = ''): string {
  return isType(type) ? specOf(type).example(message) : `{ type: '${type}', … }`;
}

/** The shape of a dialog of the type, as written in a scenario. */
function shape(type: DialogType): string {
  const { fields, shape } = specOf(type);
  return (
    shape ??
    `{ type: '${type}', ${Object.entries(fields)
      .map(([name, value]) => `${name}: ${value}`)
      .join(', ')} }`
  );
}

/**
 * Checks the `dialog` option at runtime, as scenarios are plain JS: the type, and that it has exactly the fields of
 * its type. Throws with the expected shape.
 */
export function validateDialog(dialog: unknown): Dialog | undefined {
  if (dialog === undefined) return undefined;
  const fail = (problem: string, type?: DialogType): never => {
    const expected = type ? shape(type) : `{ type: ${TYPES.map((t) => `'${t}'`).join(' | ')}, … }`;
    throw new Error(`click: ${problem}; the dialog option is ${expected}`);
  };
  if (typeof dialog !== 'object' || dialog === null || Array.isArray(dialog)) return fail('dialog is not an object');
  const { type, ...rest } = dialog as Record<string, unknown>;
  if (!isType(type)) return fail(`unknown dialog type ${JSON.stringify(type)}`);
  const known = specOf(type).fields;
  const check = (problem: string) => fail(problem, type);
  for (const name of Object.keys(rest)) if (!(name in known)) check(`"${type}" has no field "${name}"`);
  for (const [name, value] of Object.entries(known)) {
    if (type === 'prompt' && name === 'text' && rest.accept !== true) {
      if ('text' in rest) check('"text" goes only with accept: true');
      continue;
    }
    if (!(name in rest)) check(`"${type}" needs "${name}"`);
    const field = rest[name];
    const ok =
      value === 'boolean'
        ? typeof field === 'boolean'
        : value === 'string'
          ? typeof field === 'string'
          : typeof field === 'string' || (Array.isArray(field) && field.every((item) => typeof item === 'string'));
    if (!ok) check(`"${name}" must be ${value}`);
  }
  if (type === 'upload') {
    const files = typeof rest.files === 'string' ? [rest.files] : (rest.files as string[]);
    if (!files.length) check('no files given');
    const relative = files.find((path) => !isAbsolutePath(path));
    if (relative) throw new Error(`click: file paths must be absolute, got "${relative}"`);
  }
  return dialog as Dialog;
}
