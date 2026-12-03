/**
 * promptfoo provider that runs one eval case through the headless Copilot CLI (`copilot -p`), the way the
 * orchestrator runs a subagent: a fresh temp working dir with the app and the skill under test (`prepareWorkDir`),
 * and a private `COPILOT_HOME`, so the session never reaches the user's session list and goes away with the dir.
 *
 * Config: `skill` (path of the skill dir from the repo root) and `model`.
 * The run dir is kept (see `metadata.runDir`) for inspection; delete `$TMPDIR/pp-evals-pf-*` to clean up.
 * Copilot CLI isn't a built-in promptfoo provider (the ACP provider is an open PR), hence this file.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareWorkDir } from '../../prepare-run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const copilotBin = join(here, '../node_modules/.bin/copilot');
const TIMEOUT_MS = 20 * 60 * 1000;

export default class CopilotCliProvider {
  constructor(options = {}) {
    this.providerId = options.id ?? 'copilot-cli';
    this.config = options.config ?? {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt) {
    const runDir = mkdtempSync(join(tmpdir(), 'pp-evals-pf-'));
    const workDir = join(runDir, 'work');
    const copilotHome = join(runDir, 'home');
    prepareWorkDir(join(repoRoot, this.config.skill), workDir);

    const started = Date.now();
    const { stdout, stderr, code } = await runCopilot(prompt, workDir, copilotHome, this.config.model);
    const trace = readTrace(copilotHome);
    const metadata = { runDir, workDir, durationMs: Date.now() - started, exitCode: code, ...trace.metadata };

    if (code !== 0 && !stdout.trim()) return { error: `copilot exited with ${code}: ${stderr.slice(-500)}`, metadata };
    return { output: stdout.trim(), tokenUsage: trace.tokenUsage, metadata };
  }
}

function runCopilot(prompt, cwd, copilotHome, model) {
  // The outer session's COPILOT_* variables must not leak into the eval run.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('COPILOT_')));
  env.COPILOT_HOME = copilotHome;
  env.COPILOT_GITHUB_TOKEN =
    process.env.COPILOT_GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token']).toString().trim();

  const args = ['-p', prompt, '-s', '--no-ask-user', '--allow-all', '--no-auto-update'];
  if (model) args.push('--model', model);
  return new Promise((resolvePromise) => {
    const child = spawn(copilotBin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    const timer = setTimeout(() => child.kill('SIGTERM'), TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, code });
    });
  });
}

/** Tool calls and token usage of the run, from the session log in the private `COPILOT_HOME`. */
function readTrace(copilotHome) {
  const sessions = join(copilotHome, 'session-state');
  const dir = existsSync(sessions) ? readdirSync(sessions).find((name) => !name.startsWith('.')) : undefined;
  const log = dir && join(sessions, dir, 'events.jsonl');
  if (!log || !existsSync(log)) return { metadata: {} };

  const toolCalls = {};
  let tokens;
  for (const line of readFileSync(log, 'utf8').split('\n').filter(Boolean)) {
    const event = JSON.parse(line);
    if (event.type === 'tool.execution_start') {
      const name = event.data.toolName;
      toolCalls[name] = (toolCalls[name] ?? 0) + 1;
    } else if (event.type === 'session.shutdown') {
      tokens = event.data.accountingSnapshot?.tokenDetails;
    }
  }
  const count = (kind) => tokens?.[kind]?.tokenCount ?? 0;
  const prompt = count('input') + count('cache_read') + count('cache_write');
  const completion = count('output');
  return {
    metadata: { sessionId: dir, toolCalls, totalToolCalls: Object.values(toolCalls).reduce((a, b) => a + b, 0) },
    tokenUsage: { total: prompt + completion, prompt, completion },
  };
}
