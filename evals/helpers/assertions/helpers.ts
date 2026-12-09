/** Helpers for the assertions: the types promptfoo gives and expects, building a result and finding files. */

import { globSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** What an assertion gets from promptfoo, and the part of it these assertions use. */
export type AssertionContext<Config, Vars = Record<string, unknown>> = {
  config: Config;
  vars: Vars;
  providerResponse: { metadata: { workingDir: string } };
};

/** What an assertion returns. */
export type AssertionResult = { pass: boolean; score: number; reason: string };

/** Builds a result: pass or fail, with the reason. */
export function result(pass: boolean, reason: string): AssertionResult {
  return { pass, score: pass ? 1 : 0, reason };
}

/** The newest file in `dir` that matches `pattern`, where a `*` stands for one path segment. */
export function findFile(dir: string, pattern: string): string | undefined {
  const files = globSync(pattern, { cwd: dir }).map((file) => join(dir, file));
  return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}
