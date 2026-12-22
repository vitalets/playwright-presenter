/** Check the last recording attempt's scroll count across all tabs and scrollers when vars.scrollCount is set. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type AssertionContext, result } from './helpers.ts';

/** Keep the tracker's log beside the agent workspace so it survives recording cleanup. */
export function scrollLogPath(workingDir: string) {
  return join(dirname(workingDir), 'scrolls.json');
}

/** Expect an exact count or an inclusive range of nonnegative integers. */
type Vars = { scrollCount?: number | [min: number, max: number] };

export default function scrolls(_output: string, { vars }: AssertionContext<unknown, Vars>) {
  const expected = vars.scrollCount;
  if (expected === undefined) return result(true, 'No scroll count specified');
  const range = Array.isArray(expected) ? expected : ([expected, expected] as const);
  const [min, max] = range;
  if (range.length !== 2 || !Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min)
    return result(
      false,
      'scrollCount must be a nonnegative integer or an inclusive [min, max] range of nonnegative integers',
    );

  const path = scrollLogPath(vars.workingDir);
  if (!existsSync(path)) return result(false, 'Missing scrolls.json for the recording');
  let log: { complete?: boolean; scrolls?: unknown };
  try {
    log = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return result(false, 'Cannot read scrolls.json');
  }
  if (log?.complete !== true) return result(false, 'Scroll tracking did not finish for the last recording');
  if (!Array.isArray(log.scrolls)) return result(false, 'Missing scroll list in scrolls.json');

  const actual = log.scrolls.length;
  const label = JSON.stringify(expected);
  return result(actual >= min && actual <= max, `Expected scroll count ${label}, found ${actual}`);
}
