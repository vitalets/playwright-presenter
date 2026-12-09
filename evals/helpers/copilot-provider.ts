/**
 * The simplest promptfoo provider for the headless Copilot CLI: runs `copilot -p <prompt>` in the working dir that
 * promptfoo's `copy_working_dir` copied for this call. The private `COPILOT_HOME` sits beside the copy, so promptfoo
 * removes both after the assertions. Authenticates with `COPILOT_GITHUB_TOKEN`, or else with the token of the GitHub
 * CLI (`gh auth token`).
 *
 * Config: `model`, the model to run.
 *
 * Vars:
 * - `env`: extra environment variables for the Copilot CLI. The agent's commands inherit them, so a case can switch the
 *   app into a test mode (e.g. `ADDING_FAILS`).
 * - `patch`: edits to the copy before the run, each `{ file, find, replace }` with `file` relative to the working dir,
 *   e.g. a bug in place of a placeholder comment. They are reverted after the run, so the diff assertion only sees the
 *   agent's own changes (an edit the agent changed can't be reverted and shows up there).
 */

import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';

const copilot = join(import.meta.dirname, '../../node_modules/.bin/copilot');

type Config = { model?: string };
type Patch = { file: string; find: string; replace: string };
type CallContext = {
  prompt: { config: { working_dir: string } };
  vars: { env?: Record<string, string>; patch?: Patch[] };
};

export default class CopilotProvider {
  providerId: string;
  config: Config;

  constructor(options: { id?: string; config?: Config } = {}) {
    this.providerId = options.id ?? 'copilot';
    this.config = options.config ?? {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt: string, context: CallContext) {
    const cwd = context.prompt.config.working_dir;
    const token =
      process.env.COPILOT_GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
    const env = {
      ...process.env,
      ...context.vars.env,
      COPILOT_HOME: join(dirname(cwd), 'home'),
      COPILOT_GITHUB_TOKEN: token,
      // A browser session of its own for this call; the app copies would otherwise share the default one.
      PLAYWRIGHT_CLI_SESSION: basename(dirname(cwd)),
    };
    const args = ['-p', prompt, '-s', '--no-ask-user', '--allow-all', '--model', String(this.config.model)];
    const patches = context.vars.patch ?? [];
    for (const { file, find, replace } of patches) replaceOnce(join(cwd, file), find, replace);
    try {
      const { stdout } = await promisify(execFile)(copilot, args, { cwd, env, maxBuffer: 1e8 });
      return { output: stdout.trim() };
    } finally {
      for (const { file, find, replace } of patches) replaceOnce(join(cwd, file), replace, find, false);
    }
  }
}

/** Replaces the first `find` in a file; throws when it's missing, unless `required` is false. */
function replaceOnce(path: string, find: string, replace: string, required = true) {
  const text = readFileSync(path, 'utf8');
  if (!text.includes(find)) {
    if (required) throw new Error(`patch: ${path} has no ${JSON.stringify(find)}`);
    return;
  }
  writeFileSync(
    path,
    text.replace(find, () => replace),
  );
}
