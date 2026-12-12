/** Runs the headless Copilot CLI in the workspace prepared by the eval hooks. */

import { execFile, execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const copilot = join(import.meta.dirname, '../../node_modules/.bin/copilot');

type Config = { model?: string };
type CallContext = {
  prompt: { config: { working_dir: string; cli_env: Record<string, string> } };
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
    const { working_dir: cwd, cli_env } = context.prompt.config;
    const token =
      process.env.COPILOT_GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
    const env = {
      ...process.env,
      ...cli_env,
      COPILOT_HOME: join(dirname(cwd), 'home'),
      COPILOT_GITHUB_TOKEN: token,
    };
    const args = ['-p', prompt, '-s', '--no-ask-user', '--allow-all', '--model', String(this.config.model)];
    const { stdout } = await promisify(execFile)(copilot, args, { cwd, env, maxBuffer: 1e8 });
    return { output: stdout.trim() };
  }
}
