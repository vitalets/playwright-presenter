/**
 * Prepares one eval run: a fresh working dir for the subagent, outside the repo so the repo's AGENTS.md doesn't leak in,
 * with a copy of `evals/app` (a git repo, so changes to it show) and a copy of the skill under test.
 *
 *   node evals/prepare-run.mjs <skill-dir> <run-dir>
 *
 * `<run-dir>` is `<workspace>/iteration-N/eval-<name>/<config>`: its `outputs/` is created here, and the working dir is
 * `workDirOf(<run-dir>)`. Prints the working dir.
 */

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('app', import.meta.url));

/** The working dir for a run dir: `<tmp>/pp-evals/<last 4 path segments joined by "-">`. */
export function workDirOf(runDir) {
  return join(tmpdir(), 'pp-evals', resolve(runDir).split('/').slice(-4).join('-'));
}

/** Creates `workDir` with the app and the skill under test, replacing whatever was there. */
export function prepareWorkDir(skillDir, workDir) {
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(join(workDir, '.agents/skills'), { recursive: true });

  // Verbatim, so node_modules/.bin links stay relative to the copy instead of pointing into evals/app.
  cpSync(appDir, join(workDir, 'app'), { recursive: true, verbatimSymlinks: true });
  cpSync(resolve(skillDir), join(workDir, '.agents/skills/playwright-presenter'), {
    recursive: true,
    dereference: true,
  });

  const git = (...args) => execFileSync('git', args, { cwd: join(workDir, 'app'), stdio: 'ignore' });
  writeFileSync(join(workDir, 'app/.gitignore'), 'node_modules/\ndist/\n.playwright-cli/\n');
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=evals', '-c', 'user.email=evals@example.com', 'commit', '-q', '-m', 'initial');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [skillDir, runDir] = process.argv.slice(2);
  if (!skillDir || !runDir) {
    console.error('Usage: node evals/prepare-run.mjs <skill-dir> <run-dir>');
    process.exit(1);
  }
  const workDir = workDirOf(runDir);
  prepareWorkDir(skillDir, workDir);
  mkdirSync(join(resolve(runDir), 'outputs'), { recursive: true });
  console.log(workDir);
}
