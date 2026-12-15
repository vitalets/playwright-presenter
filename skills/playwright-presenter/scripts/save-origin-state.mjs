/**
 * Cuts a storage state file saved from the user's own browser down to one app, so it can be loaded into a clean
 * browser for recording:
 * - Keeps the cookies the app's origin gets: those set for its host or a parent domain (e.g. `.example.com` for
 *   `app.example.com`), including chunked ones (e.g. `authjs.session-token.0`, `.1`). Drops every other site's.
 * - Keeps the local storage of that origin only.
 * - Writes the result with mode 600 and deletes the full state file at once.
 * - Prints only the names of the kept cookies, never their values.
 * Self-contained (Node built-ins), so it runs with plain Node and no install:
 *
 *   node save-origin-state.mjs <full-state.json> <origin> <out.json>
 */

import fs from 'node:fs';

const [input, originArg, output] = process.argv.slice(2);
if (!input || !originArg || !output) {
  console.error('Usage: node save-origin-state.mjs <full-state.json> <origin> <out.json>');
  process.exit(1);
}

let full;
try {
  full = JSON.parse(fs.readFileSync(input, 'utf8'));
} finally {
  // The full state holds every site's session: never leave it behind, even when it can't be read.
  fs.rmSync(input, { force: true });
}

const origin = new URL(originArg).origin;
const host = new URL(origin).hostname;

const cookies = (full.cookies ?? []).filter((cookie) => {
  const domain = cookie.domain.replace(/^\./, '');
  return host === domain || host.endsWith(`.${domain}`);
});
const origins = (full.origins ?? []).filter((entry) => entry.origin === origin);

fs.writeFileSync(output, JSON.stringify({ cookies, origins }, null, 2), { mode: 0o600 });
// `mode` applies only to a new file: tighten an existing one too.
fs.chmodSync(output, 0o600);

const localStorageCount = origins.reduce((sum, entry) => sum + (entry.localStorage?.length ?? 0), 0);
console.log(`Saved ${output}`);
console.log(`Cookies (${cookies.length}): ${cookies.map((cookie) => cookie.name).join(', ') || 'none'}`);
console.log(`Local storage items for ${origin}: ${localStorageCount}`);
if (cookies.length === 0 && localStorageCount === 0) {
  console.log('Nothing kept: the browser may not be signed in to this origin.');
  process.exit(2);
}
