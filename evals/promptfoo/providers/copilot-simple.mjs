/**
 * The simplest promptfoo provider for the headless Copilot CLI: `copilot -p <prompt>` in the working dir that
 * promptfoo's `copy_working_dir` made for this call. The private `COPILOT_HOME` sits beside it, so promptfoo removes
 * both after the assertions. Needs `COPILOT_GITHUB_TOKEN` in the environment.
 */

import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const copilot = join(dirname(fileURLToPath(import.meta.url)), '../node_modules/.bin/copilot');

export default class CopilotSimpleProvider {
  constructor(options = {}) {
    this.providerId = options.id ?? 'copilot-simple';
    this.config = options.config ?? {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt, context) {
    const cwd = context.prompt.config.working_dir;
    const env = { ...process.env, COPILOT_HOME: join(dirname(cwd), 'home') };
    const args = ['-p', prompt, '-s', '--no-ask-user', '--allow-all', '--model', this.config.model];
    const { stdout } = await promisify(execFile)(copilot, args, { cwd, env, maxBuffer: 1e8 });
    return { output: stdout.trim() };
  }
}
