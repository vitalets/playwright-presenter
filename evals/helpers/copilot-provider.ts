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
 *   app into a test mode.
 * - `patch`: edits to the copy before the run, each `{ file, find, replace }` with `file` relative to the working dir,
 *   e.g. a bug in place of a placeholder comment. They are reverted after the run, so the diff assertion only sees the
 *   agent's own changes (an edit the agent changed can't be reverted and shows up there).
 *
 * After the run, even a failed one, the recording's files (`RESULT_FILES`, from the newest recording dir) are copied
 * to `eval-results/run-<N>/<case description>/` (`-2`, `-3`… for repeats), whose path goes to `metadata.resultsDir`.
 * `N` is one more than the highest existing run. Old results are never removed.
 */

import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { findFile } from './assertions/helpers.ts';

const copilot = join(import.meta.dirname, '../../node_modules/.bin/copilot');
const resultsRoot = join(import.meta.dirname, '../../eval-results');
const RESULT_FILES = ['plan.md', 'scenario.js', 'setup.js', 'cleanup.js', 'video.mp4'];

type Config = { model?: string };
type Patch = { file: string; find: string; replace: string };
type CallContext = {
  prompt: { config: { working_dir: string } };
  vars: { env?: Record<string, string>; patch?: Patch[] };
  test?: { description?: string };
  repeatIndex?: number;
  testIdx?: number;
};

/** The dir of this `promptfoo eval` process's results, picked on first use. */
let runDir: string | undefined;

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
    let resultsDir: string;
    let output: string;
    try {
      const { stdout } = await promisify(execFile)(copilot, args, { cwd, env, maxBuffer: 1e8 });
      output = stdout.trim();
    } finally {
      for (const { file, find, replace } of patches) replaceOnce(join(cwd, file), replace, find, false);
      resultsDir = saveResults(cwd, context);
    }
    return { output, metadata: { resultsDir } };
  }
}

/** Copies the files of the newest recording in `cwd` to the case's results dir and returns that dir. */
function saveResults(cwd: string, context: CallContext) {
  runDir ??= join(resultsRoot, `run-${lastRunNumber() + 1}`);
  const description = context.test?.description ?? `test-${context.testIdx ?? 0}`;
  const name = description.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '');
  const repeat = context.repeatIndex ?? 0;
  const dir = join(runDir, repeat ? `${name}-${repeat + 1}` : name);
  mkdirSync(dir, { recursive: true });
  const recording = findFile(cwd, 'recordings/*/*');
  for (const file of RESULT_FILES) {
    const source = recording && join(recording, file);
    if (source && existsSync(source)) copyFileSync(source, join(dir, file));
  }
  return dir;
}

/** The highest `N` among the `eval-results/run-<N>` dirs, or 0. */
function lastRunNumber() {
  if (!existsSync(resultsRoot)) return 0;
  const numbers = readdirSync(resultsRoot).map((entry) => Number(/^run-(\d+)$/.exec(entry)?.[1] ?? 0));
  return Math.max(0, ...numbers);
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
