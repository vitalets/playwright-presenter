/**
 * promptfoo extension hook (see `extensions` in `promptfooconfig.yaml`) that puts a skill into every workspace, where
 * the agent finds it. promptfoo copies the workspace for every run, so every copy has the skill. The hook rebuilds
 * the skill's `scripts/presenter-lib.js` before the evals and removes the skill and any empty parent folders afterward.
 *
 * Inputs, from the `env` section of the config:
 * - `SKILL_SOURCE`: the skill to copy, relative to the repo root, e.g. `skills-dev/playwright-presenter`.
 * - `WORKSPACES_DIR`: the dir whose every subfolder is a workspace to copy it into, relative to the repo root, e.g.
 *   `evals/workspaces`.
 */

import { cpSync, mkdirSync, readdirSync, rmdirSync, rmSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { writeBundle } from '../../scripts/bundle.ts';

const root = resolve(import.meta.dirname, '../..');

/** Skill folders the agents read in a workspace: `.agents/` for Copilot and Codex, `.claude/` for Claude Code. */
const skillDirs = ['.agents/skills', '.claude/skills'];

export async function copySkill(hookName: string, context: { suite?: { env?: Record<string, string> } }) {
  if (hookName !== 'beforeAll' && hookName !== 'afterAll') return;
  const { SKILL_SOURCE, WORKSPACES_DIR } = context.suite?.env ?? {};
  if (!SKILL_SOURCE || !WORKSPACES_DIR)
    throw new Error('copySkill needs SKILL_SOURCE and WORKSPACES_DIR in the config env');
  const source = resolve(root, SKILL_SOURCE);
  const workspacesDir = resolve(root, WORKSPACES_DIR);
  const targets = readdirSync(workspacesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => skillDirs.map((dir) => resolve(workspacesDir, entry.name, dir, basename(source))));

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
