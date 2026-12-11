/**
 * promptfoo extension hook (see `extensions` in `promptfooconfig.yaml`) that runs every case with the prompt in
 * `OVERWRITE_EVAL_PROMPT`, when it's set, instead of the case's own `prompt` var. The case's other vars and its checks
 * still apply.
 */

type Test = { vars?: Record<string, unknown> };

export function overwritePrompt(hookName: string, context: { test?: Test }) {
  const prompt = process.env.OVERWRITE_EVAL_PROMPT;
  if (hookName !== 'beforeEach' || !prompt || !context.test) return;
  return { test: { ...context.test, vars: { ...context.test.vars, prompt } } };
}
