/**
 * promptfoo assertion on what the agent changed in its working dir: its files compared with the dir it started from.
 * A file counts as changed when it was added, removed or edited.
 *
 * Config (paths are relative to the working dir; `.` is all of it):
 * - `base`: the dir to compare with, relative to the repo root, e.g. `evals/app` (what `copy_working_dir` copied).
 * - `unchanged`: paths where nothing may have changed, e.g. `.` (the video shows the app as it is).
 * - `changed`: paths where something must have changed, e.g. `recordings`.
 * - `ignore`: names or paths to leave out, e.g. `recordings` (any file or folder with that name) or `app/dist`.
 *   `node_modules` and `.playwright-cli` are always left out.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { type AssertionContext, result } from './helpers.ts';

type Config = {
  base: string;
  unchanged?: string[];
  changed?: string[];
  ignore?: string[];
};

export default function diff(_output: string, context: AssertionContext<Config>) {
  const { base, unchanged = [], changed = [], ignore = [] } = context.config;
  const skip = [...ignore, 'node_modules', '.playwright-cli'];
  const before = hashFiles(resolve(import.meta.dirname, '../../..', base), skip);
  const after = hashFiles(context.providerResponse.metadata.workingDir, skip);
  const changes = [...new Set([...before.keys(), ...after.keys()])].filter(
    (file) => before.get(file) !== after.get(file),
  );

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

/** The files of a dir as a map of relative path to content hash. */
function hashFiles(dir: string, ignore: string[]): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      const file = relative(dir, path);
      if (ignore.some((item) => (item.includes('/') ? file === item : entry.name === item))) continue;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.set(file, createHash('sha1').update(readFileSync(path)).digest('hex'));
    }
  };
  walk(dir);
  return files;
}
