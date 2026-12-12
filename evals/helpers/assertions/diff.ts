/**
 * Compares the agent's files with a snapshot taken after setup applied the case patches.
 *
 * Config (paths are relative to the working dir; `.` is all of it):
 * - `unchanged`: paths where nothing may have changed, e.g. `.` (the video shows the app as it is).
 * - `changed`: paths where something must have changed, e.g. `recordings`.
 * - `ignore`: names or paths to leave out, e.g. `recordings` (any file or folder with that name) or `app/dist`.
 *   `node_modules`, `.playwright-cli` and the files Git ignores in the workspace are always left out.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { type AssertionContext, result } from './helpers.ts';

type Config = {
  unchanged?: string[];
  changed?: string[];
  ignore?: string[];
};

const skipped = ['node_modules', '.playwright-cli'];

/** Saves the initial file hashes outside the agent workspace. */
export function writeBaseline(workingDir: string) {
  writeFileSync(join(dirname(workingDir), 'baseline.json'), JSON.stringify([...hashFiles(workingDir, skipped)]));
}

export default function diff(_output: string, context: AssertionContext<Config, { workspace: string }>) {
  const { unchanged = [], changed = [], ignore = [] } = context.config;
  const { workspace, workingDir } = context.vars;
  const before = new Map<string, string>(JSON.parse(readFileSync(join(dirname(workingDir), 'baseline.json'), 'utf8')));
  const after = hashFiles(workingDir, skipped);
  const files = [...new Set([...before.keys(), ...after.keys()])].filter((file) => !isIgnored(file, ignore));
  const gitIgnored = gitIgnoredFiles(resolve(import.meta.dirname, '../../workspaces', workspace), files);
  const changes = files.filter((file) => !gitIgnored.has(file) && before.get(file) !== after.get(file));

  const inside = (file: string, path: string) => path === '.' || file === path || file.startsWith(`${path}/`);
  const unexpected = changes.filter((file) => unchanged.some((path) => inside(file, path)));
  const missing = changed.filter((path) => !changes.some((file) => inside(file, path)));
  if (unexpected.length || missing.length) {
    const reasons = [
      unexpected.length && `changed: ${unexpected.join(', ')}`,
      missing.length && `no changes in: ${missing.join(', ')}`,
    ];
    return result(false, reasons.filter(Boolean).join('; '));
  }
  return result(true, `${changes.length} files changed`);
}

/** Checks directory or file names, or paths relative to the workspace root. */
function isIgnored(file: string, ignore: string[]) {
  return ignore.some((item) =>
    item.includes('/') ? file === item || file.startsWith(`${item}/`) : file.split('/').includes(item),
  );
}

/** The files of a dir as a map of relative path to content hash. */
function hashFiles(dir: string, ignore: string[]): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      const file = relative(dir, path);
      if (isIgnored(file, ignore)) continue;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.set(file, createHash('sha1').update(readFileSync(path)).digest('hex'));
    }
  };
  walk(dir);
  return files;
}

/**
 * The files, relative to `dir`, that Git ignores there. `--no-index` matches the rules on paths that don't exist in
 * `dir`, e.g. the files the agent added to its copy.
 */
function gitIgnoredFiles(dir: string, files: string[]): Set<string> {
  const git = spawnSync('git', ['check-ignore', '--no-index', '--stdin'], { cwd: dir, input: files.join('\n') });
  // Exit code 1 means that no file is ignored.
  if (git.status !== 0 && git.status !== 1) throw new Error(`git check-ignore failed: ${git.stderr}`);
  return new Set(git.stdout.toString().split('\n').filter(Boolean));
}
