/**
 * promptfoo extension hook (see `extensions` in `promptfooconfig.yaml`) that puts a skill into every workspace, where
 * the agent finds it. promptfoo copies the workspace for every run, so every copy has the skill. It rebuilds the
 * skill's `presenter.js` bundle first, and removes the skill from the workspaces after the evals, along with the
 * folders that held it as far as they are empty then.
 *
 * Inputs, from the `env` section of the config:
 * - `SKILL_SOURCE`: the skill to copy, relative to the repo root, e.g. `skills-dev/playwright-presenter`.
 * - `WORKSPACES_DIR`: the dir whose every subfolder is a workspace to copy it into, relative to the repo root, e.g.
 *   `evals/workspaces`.
 * - `SKILL_TARGET`: where to copy it to, relative to each workspace, e.g. `.agents/skills/playwright-presenter`.
 */

import { cpSync, mkdirSync, readdirSync, rmdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { writeBundle } from '../../scripts/bundle.ts';

const root = resolve(import.meta.dirname, '../..');

export async function copySkill(hookName: string, context: { suite?: { env?: Record<string, string> } }) {
  if (hookName !== 'beforeAll' && hookName !== 'afterAll') return;
  const { SKILL_SOURCE, WORKSPACES_DIR, SKILL_TARGET } = context.suite?.env ?? {};
  if (!SKILL_SOURCE || !WORKSPACES_DIR || !SKILL_TARGET)
    throw new Error('copySkill needs SKILL_SOURCE, WORKSPACES_DIR and SKILL_TARGET in the config env');
  const source = resolve(root, SKILL_SOURCE);
  const workspacesDir = resolve(root, WORKSPACES_DIR);
  const targets = readdirSync(workspacesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => resolve(workspacesDir, entry.name, SKILL_TARGET));

  if (hookName === 'beforeAll') {
    await writeBundle();
    for (const target of targets) {
      rmSync(target, { recursive: true, force: true });
      mkdirSync(dirname(target), { recursive: true });
      cpSync(source, target, { recursive: true, dereference: true });
    }
  } else if (hookName === 'afterAll') {
    for (const target of targets) {
      rmSync(target, { recursive: true, force: true });
      for (let dir = dirname(target); dir !== root && dir.startsWith(root); dir = dirname(dir)) {
        try {
          rmdirSync(dir);
        } catch {
          break;
        }
      }
    }
  }
}
