/** Runs a scenario as numbered steps: returns the steps that passed, or throws an error naming the failed one. */

import { getErrorMessage } from './utils.js';

/**
 * Runs one step of a scenario: the action, then the check that waits for what the step should show. The check gets
 * what the action returned (e.g. the tab it opened), and so does the caller.
 */
export type StepFn = <T>(
  title: string,
  action: () => Promise<T>,
  check?: (result: T) => Promise<unknown>,
) => Promise<T>;

/**
 * Calls `body` with a `step` function and returns the steps that passed, each with what its action returned when it's
 * a string (e.g. a helper's message). A failed step throws an error with its number and title, whether its action or
 * its check failed, and the steps that passed before it.
 */
export async function runScenario(body: (step: StepFn) => Promise<void>): Promise<string[]> {
  const passed: string[] = [];
  const step: StepFn = async (title, action, check) => {
    const number = passed.length + 1;
    const run = async <R>(part: string, fn: () => Promise<R>): Promise<R> => {
      try {
        return await fn();
      } catch (error) {
        const steps = passed.length ? `\nPassed steps:\n${passed.join('\n')}` : '';
        throw new Error(`Step ${number} (${title}), ${part}: ${getErrorMessage(error)}${steps}`, { cause: error });
      }
    };
    const result = await run('action', action);
    if (check) await run('check', () => check(result));
    passed.push(`${number}. ${title}${typeof result === 'string' ? `: ${result}` : ''}`);
    return result;
  };
  await body(step);
  return passed;
}
