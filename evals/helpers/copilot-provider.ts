/**
 * The simplest promptfoo provider for the headless Copilot CLI: runs `copilot -p <prompt>` in the working dir that
 * promptfoo's `copy_working_dir` copied for this call. The private `COPILOT_HOME` sits beside the copy, so promptfoo
 * removes both after the assertions. Authenticates with `COPILOT_GITHUB_TOKEN`, or else with the token of the GitHub
 * CLI (`gh auth token`).
 *
 * Config: `model`, the model to run.
 *
 * Vars: `env`, extra environment variables for the Copilot CLI. The agent's commands inherit them, so a case can switch
 * the app into a test mode (e.g. `EMPTY_AFTER_FIRST`) without the agent seeing it.
 */

import { execFile, execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';

const copilot = join(import.meta.dirname, '../../node_modules/.bin/copilot');

type Config = { model?: string };
type CallContext = {
  prompt: { config: { working_dir: string } };
  vars: { env?: Record<string, string> };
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
    const { stdout } = await promisify(execFile)(copilot, args, { cwd, env, maxBuffer: 1e8 });
    return { output: stdout.trim() };
  }
}
