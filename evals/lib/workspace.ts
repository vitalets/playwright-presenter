/** Prepares each eval workspace before the provider runs and saves its recording after assertions finish. */

import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { writeBaseline } from '../helpers/assertions/diff.ts';
import { findFile } from '../helpers/assertions/helpers.ts';
import { scrollLogPath } from '../helpers/assertions/scrolls.ts';

const workspaces = resolve(import.meta.dirname, '../workspaces');
const resultsRoot = resolve(import.meta.dirname, '../results');
const recordingFiles = ['plan.md', 'scenario.js', 'setup.js', 'cleanup.js', 'video.mp4'];
const temporaryDirs = new Set<string>();
let runDir: string | undefined;

type EvalTest = {
  description?: string;
  vars: {
    workspace: string;
    prompt: string;
    workingDir?: string;
    storageDir?: string;
    /** Extra environment variables for the agent's process. */
    env?: Record<string, string>;
    /** Files written into the workspace copy, e.g. the files a case uploads, so the app dir doesn't keep them. */
    addFiles?: { path: string; content: string }[];
    patch?: { file: string; find: string; replace: string }[];
  };
  options?: { additional_directories?: string[] };
};

type EvalResult = {
  testIdx?: number;
  repeatIndex?: number;
  metadata?: Record<string, unknown>;
  response?: { metadata?: Record<string, unknown> };
};

export function beforeEach({ test }: { test: EvalTest }) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'presenter-eval-'));
  temporaryDirs.add(root);
  try {
    const source = realpathSync(resolve(workspaces, test.vars.workspace));
    if (dirname(source) !== workspaces) throw new Error(`Invalid eval workspace: ${test.vars.workspace}`);
    const workingDir = join(root, 'workspace');
    cpSync(source, workingDir, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (entry) => {
        if (lstatSync(entry).isSymbolicLink()) {
          const target = relative(source, realpathSync(entry));
          if (isAbsolute(readlinkSync(entry)) || target === '..' || target.startsWith(`..${sep}`)) {
            throw new Error(`Eval workspace symlink must be relative and stay inside the workspace: ${entry}`);
          }
        }
        return true;
      },
    });
    for (const { path, content } of test.vars.addFiles ?? []) {
      const file = resolve(workingDir, path);
      if (!file.startsWith(`${workingDir}${sep}`)) throw new Error(`File is outside the eval workspace: ${path}`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    for (const patch of test.vars.patch ?? []) {
      const file = realpathSync(resolve(workingDir, patch.file));
      if (!file.startsWith(`${workingDir}${sep}`))
        throw new Error(`Patch is outside the eval workspace: ${patch.file}`);
      const text = readFileSync(file, 'utf8');
      if (!text.includes(patch.find)) throw new Error(`patch: ${patch.file} has no ${JSON.stringify(patch.find)}`);
      writeFileSync(
        file,
        text.replace(patch.find, () => patch.replace),
      );
    }
    writeBaseline(workingDir);

    // The app keeps its data and request log here, outside the workspace, so the agent can't reset or remove them.
    const storageDir = join(root, 'storage');
    mkdirSync(storageDir);

    const playwrightDaemonDir = join(homedir(), 'Library', 'Caches', 'ms-playwright', 'daemon');
    const additionalDirectories = [...(test.options?.additional_directories ?? []), storageDir];
    if (process.platform === 'darwin' && existsSync(playwrightDaemonDir)) {
      additionalDirectories.push(playwrightDaemonDir);
    }

    const env = {
      npm_config_cache: join(root, 'npm-cache'),
      ...test.vars.env,
      PLAYWRIGHT_CLI_SESSION: basename(root),
      PLAYWRIGHT_MCP_INIT_PAGE: resolve(import.meta.dirname, 'scroll-tracker.mjs'),
      PRESENTER_SCROLL_LOG: scrollLogPath(workingDir),
      APP_STORAGE_DIR: storageDir,
    };

    return {
      test: {
        ...test,
        vars: {
          ...test.vars,
          workingDir,
          storageDir,
          codexPrompt: test.vars.prompt.replace(/^\s*\/playwright-presenter(?=\s|$)/, '$playwright-presenter'),
        },
        options: {
          ...test.options,
          working_dir: workingDir,
          additional_directories: additionalDirectories,
          // Copilot and Codex take the agent's environment from `cli_env`, Claude from `env`.
          cli_env: env,
          env,
        },
      },
    };
  } catch (error) {
    cleanup(root);
    throw error;
  }
}

export function afterEach({ test, result }: { test: EvalTest; result: EvalResult }) {
  const cwd = test.vars.workingDir;
  if (!cwd || !temporaryDirs.has(dirname(cwd))) return;
  try {
    const resultsDir = saveResults(
      cwd,
      test.vars.storageDir,
      test.description ?? `test-${result.testIdx ?? 0}`,
      result.repeatIndex ?? 0,
    );
    const metadata = { ...result.metadata, resultsDir };
    const response = result.response && {
      ...result.response,
      metadata: { ...result.response.metadata, resultsDir },
    };
    return { result: { ...result, metadata, response } };
  } finally {
    cleanup(dirname(cwd));
  }
}

export function afterAll() {
  for (const root of temporaryDirs) cleanup(root);
  runDir = undefined;
}

/** Removes the workspace and its private Copilot home. */
function cleanup(root: string) {
  rmSync(root, { recursive: true, force: true });
  temporaryDirs.delete(root);
}

/** Copies the files from the newest recording and the app's storage to the persistent case directory. */
function saveResults(cwd: string, storageDir: string | undefined, description: string, repeat: number) {
  runDir ??= createRunDir();
  const name = description.replace(/[^\w.-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '') || 'case';
  const base = repeat ? `${name}-${repeat + 1}` : name;
  let dir = join(runDir, base);
  for (let suffix = 2; !createDir(dir); suffix++) dir = join(runDir, `${base}-${suffix}`);

  const recording = findFile(cwd, 'recordings/*/*');
  if (recording) {
    for (const file of recordingFiles) {
      const source = join(recording, file);
      if (existsSync(source)) copyFileSync(source, join(dir, file));
    }
  }
  const log = scrollLogPath(cwd);
  if (existsSync(log)) copyFileSync(log, join(dir, basename(log)));
  if (storageDir && readdirSync(storageDir).length) cpSync(storageDir, join(dir, 'storage'), { recursive: true });
  return dir;
}

/** Reserves the next run directory without overwriting results from concurrent eval processes. */
function createRunDir() {
  mkdirSync(resultsRoot, { recursive: true });
  const numbers = readdirSync(resultsRoot).map((entry) => Number(/^run-(\d+)$/.exec(entry)?.[1] ?? 0));
  for (let number = Math.max(0, ...numbers) + 1; ; number++) {
    const dir = join(resultsRoot, `run-${number}`);
    if (createDir(dir)) return dir;
  }
}

/** Returns false when another case or process already created the directory. */
function createDir(dir: string) {
  try {
    mkdirSync(dir);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}
