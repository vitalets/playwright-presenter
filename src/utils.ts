/** Generic helpers that don't depend on the presenter's state or Playwright. */

/** Formats a count with its word, pluralized in English: `1 match`, `2 matches`, `3 elements`. */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word.endsWith('h') ? 'es' : 's'}`;

/** Escapes text for use in html content and double-quoted attributes. */
export function escapeHtml(text: string): string {
  return text.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c] ?? c);
}
