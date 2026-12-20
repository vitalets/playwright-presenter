/**
 * promptfoo assertion on several files in the agent's working dir at once. It passes when every file check passes, and
 * the reason lists the failing ones.
 *
 * Config: `files`, a list of checks with:
 * - `path`: the file, relative to the working dir. A `*` stands for one path segment (e.g. the date folder in
 *   `recordings`); with several matches, the newest file is used.
 *   A path starting with `<storage>/` is in the app's storage dir instead (`APP_STORAGE_DIR`, see
 *   `evals/lib/workspace.ts`), e.g. `<storage>/db.json`.
 * - `exists`: whether the file must exist (default `true`). With `false`, the other options are not used.
 * - `optional`: a missing file passes; an existing one is still checked.
 * - `contains`, `notContains`: a string or list of strings the file must or must not include.
 * - `ignoreCase`: compare without regard to case.
 */

import { readFileSync } from 'node:fs';
import { type AssertionContext, findFile, result } from './helpers.ts';

const STORAGE_PREFIX = '<storage>/';

type FileCheck = {
  path: string;
  exists?: boolean;
  optional?: boolean;
  contains?: string | string[];
  notContains?: string | string[];
  ignoreCase?: boolean;
};

export default function files(
  _output: string,
  context: AssertionContext<{ files: FileCheck[] }, { storageDir: string }>,
) {
  const { workingDir, storageDir } = context.vars;
  const failures = context.config.files.flatMap((check) => {
    const problem = checkFile(workingDir, storageDir, check);
    return problem ? [problem] : [];
  });
  return failures.length ? result(false, failures.join('; ')) : result(true, `${context.config.files.length} files ok`);
}

/** Returns what is wrong with the file, or nothing when the check passes. */
function checkFile(workDir: string, storageDir: string, check: FileCheck): string | undefined {
  const { path, exists = true, optional = false, contains = [], notContains = [], ignoreCase = false } = check;
  const storagePath = path.startsWith(STORAGE_PREFIX) && path.slice(STORAGE_PREFIX.length);
  const found = storagePath ? findFile(storageDir, storagePath) : findFile(workDir, path);
  if (!found) return exists && !optional ? `${path} does not exist` : undefined;
  if (!exists) return `${path} exists`;

  const normalize = (text: string) => (ignoreCase ? text.toLowerCase() : text);
  const content = normalize(readFileSync(found, 'utf8'));
  const missing = [contains].flat().filter((text) => !content.includes(normalize(text)));
  const present = [notContains].flat().filter((text) => content.includes(normalize(text)));
  if (!missing.length && !present.length) return undefined;
  const reasons = [missing.length && `lacks ${missing.join(', ')}`, present.length && `has ${present.join(', ')}`];
  return `${path} ${reasons.filter(Boolean).join('; ')}`;
}
