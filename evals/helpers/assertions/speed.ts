/** Require scenario.js to omit `speed:` unless the case specifies vars.speed. */
import { readFileSync } from 'node:fs';
import { type AssertionContext, findFile, result } from './helpers.ts';

export default function speed(_output: string, { vars }: AssertionContext<unknown, { speed?: number }>) {
  const file = findFile(vars.workingDir, 'recordings/*/*/scenario.js');
  if (!file) return result(false, 'Missing scenario.js');

  const scenario = readFileSync(file, 'utf8');
  if (vars.speed === undefined) return result(!scenario.includes('speed:'), 'Expected scenario.js to omit speed:');

  const values = [...scenario.matchAll(/speed:\s*([^,}]*)/g)].map((match) => match[1]?.trim());
  const matches = values.length === 1 && values[0] === String(vars.speed);
  return result(matches, `Expected scenario.js to set speed: ${vars.speed}`);
}
