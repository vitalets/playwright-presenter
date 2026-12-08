/**
 * promptfoo assertion on a file in the agent's working dir.
 *
 * Config:
 * - `path`: the file, relative to the working dir. A `*` stands for one path segment (e.g. the date folder in
 *   `recordings`); with several matches, the newest file is used.
 * - `exists`: whether the file must exist (default `true`). With `false`, the other options are not used.
 * - `contains`, `notContains`: strings the file must or must not include.
 * - `ignoreCase`: compare without regard to case.
 */

import { readFileSync } from 'node:fs';
import { type AssertionContext, findFile, result } from './helpers.ts';

type Config = {
  path: string;
  exists?: boolean;
  contains?: string[];
  notContains?: string[];
  ignoreCase?: boolean;
};

export default function file(_output: string, context: AssertionContext<Config>) {
  const { path, exists = true, contains = [], notContains = [], ignoreCase = false } = context.config;
  const found = findFile(context.providerResponse.metadata.workingDir, path);
  if (!found) return result(!exists, `${path} does not exist`);
  if (!exists) return result(false, `${path} exists`);

  const normalize = (text: string) => (ignoreCase ? text.toLowerCase() : text);
  const content = normalize(readFileSync(found, 'utf8'));
  const missing = contains.filter((text) => !content.includes(normalize(text)));
  const present = notContains.filter((text) => content.includes(normalize(text)));
  if (missing.length || present.length) {
    const reasons = [missing.length && `lacks ${missing.join(', ')}`, present.length && `has ${present.join(', ')}`];
    return result(false, `${path} ${reasons.filter(Boolean).join('; ')}`);
  }
  return result(true, `${path} ok`);
}
