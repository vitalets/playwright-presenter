/**
 * promptfoo extension hook (see `extensions` in `promptfooconfig.yaml`) that puts a skill into the app, where the
 * agent finds it. promptfoo copies the app for every run, so every copy has the skill. It rebuilds the skill's
 * `presenter.js` bundle first, and removes the skill from the app after the evals.
 *
 * Inputs, from the `env` section of the config, with paths relative to the repo root:
 * - `SKILL_SOURCE`: the skill to copy, e.g. `skills-dev/playwright-presenter`.
 * - `SKILL_TARGET`: where to copy it to, e.g. `evals/workspaces/todo-app/.agents/skills/playwright-presenter`.
 */

import { cpSync, mkdirSync, rmdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { writeBundle } from '../../scripts/bundle.ts';

const root = resolve(import.meta.dirname, '../..');

export async function copySkill(hookName: string, context: { suite?: { env?: Record<string, string> } }) {
  if (hookName !== 'beforeAll' && hookName !== 'afterAll') return;
  const { SKILL_SOURCE, SKILL_TARGET } = context.suite?.env ?? {};
  if (!SKILL_SOURCE || !SKILL_TARGET)
    throw new Error('copySkill needs SKILL_SOURCE and SKILL_TARGET in the config env');
  const source = resolve(root, SKILL_SOURCE);
  const target = resolve(root, SKILL_TARGET);

  if (hookName === 'beforeAll') {
    await writeBundle();
    rmSync(target, { recursive: true, force: true });
    mkdirSync(dirname(target), { recursive: true });
    cpSync(source, target, { recursive: true, dereference: true });
  } else if (hookName === 'afterAll') {
    rmSync(target, { recursive: true, force: true });
    // Also the folders that held it, as far as they are empty now.
    for (let dir = dirname(target); dir !== root && dir.startsWith(root); dir = dirname(dir)) {
      try {
        rmdirSync(dir);
      } catch {
        break;
      }
    }
  }
}
