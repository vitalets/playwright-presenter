/**
 * Points the evals at the dev or the released skill: (re)creates the gitignored symlink
 * `evals/.agents/skills/playwright-presenter` to `skills-dev/playwright-presenter` (`dev`, the default) or
 * `skills/playwright-presenter` (`prod`). For `dev` it also rebuilds the bundle, so the skill has `presenter.js`.
 *
 *   npm run switch-evals-skill -- dev|prod
 */

import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeBundle } from './bundle.ts';

const root = new URL('../', import.meta.url);
const targets = {
  dev: fileURLToPath(new URL('skills-dev/playwright-presenter', root)),
  prod: fileURLToPath(new URL('skills/playwright-presenter', root)),
};
const link = fileURLToPath(new URL('evals/.agents/skills/playwright-presenter', root));

const mode = process.argv[2] ?? 'dev';
if (mode !== 'dev' && mode !== 'prod') {
  console.error('Usage: npm run switch-evals-skill -- dev|prod');
  process.exit(1);
}

if (mode === 'dev') await writeBundle();
mkdirSync(dirname(link), { recursive: true });
rmSync(link, { force: true });
symlinkSync(relative(dirname(link), targets[mode]), link, 'dir');
console.log(`Evals use the ${mode} skill: ${link} -> ${targets[mode]}`);
