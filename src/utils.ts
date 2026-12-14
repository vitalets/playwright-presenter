/** Generic helpers that don't depend on the presenter's state or Playwright. */

import type { Overlay } from './types.js';

/** Formats a count with its word, pluralized in English: `1 match`, `2 matches`, `3 elements`. */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word.endsWith('h') ? 'es' : 's'}`;

/** Escapes text for use in html content and double-quoted attributes. */
export function escapeHtml(text: string): string {
  return text.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c] ?? c);
}

/**
 * Returns the message of a thrown value. It checks for a `message` rather than `instanceof Error`: an error from
 * another realm (e.g. each `run-code` call's own `vm` context) isn't an instance of this realm's `Error`.
 */
export function getErrorMessage(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' ? message : String(error);
}

/** Whether the path is absolute, on POSIX (`/…`) or Windows (`C:\…`, `\\server\…`). Bundles can't use `node:path`. */
export const isAbsolutePath = (path: string) => /^(\/|[a-zA-Z]:[\\/]|\\\\)/.test(path);

/** The last segment of a path, POSIX or Windows. */
export const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** Shortens text longer than `max` chars to `max`, replacing its middle with an ellipsis: `abcd…wxyz`. */
export function truncateMiddle(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const head = Math.ceil((max - 1) / 2);
  return `${chars.slice(0, head).join('')}…${chars.slice(chars.length - (max - 1 - head)).join('')}`;
}

/** Removes the overlay, if any. Failures are ignored: the page may have closed. */
export async function disposeOverlay(overlay: Overlay | null): Promise<void> {
  if (overlay) await overlay.dispose().catch(() => {});
}
