/**
 * Grades one eval run by cheap, deterministic checks and writes `<run-dir>/grading.json` in skill-creator's format.
 * Checks only what the skill controls: the files it must produce, the app left untouched, scenario rules, the
 * report. The video is only checked for its size and format, not its content.
 *
 *   node evals/check-run.mjs <run-dir> <eval-name>
 *
 * Expects the subagent's final report in `<run-dir>/outputs/report.md`. Copies the run's recording into `outputs/`.
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { workDirOf } from './prepare-run.mjs';

const [runDirArg, evalName] = process.argv.slice(2);
if (!runDirArg || !evalName) {
  console.error('Usage: node evals/check-run.mjs <run-dir> <eval-name>');
  process.exit(1);
}
const runDir = resolve(runDirArg);
const workDir = workDirOf(runDir);
const outputs = join(runDir, 'outputs');

const results = [];
const check = (text, fn) => {
  try {
    const evidence = fn();
    results.push({
      text,
      passed: evidence !== false && evidence !== null,
      evidence: evidence === true ? 'ok' : String(evidence),
    });
  } catch (e) {
    results.push({ text, passed: false, evidence: e.message });
  }
};
/** Passes with `evidence` when `ok`, otherwise fails with `why`. */
const verdict = (ok, evidence, why) => (ok ? evidence : fail(why));
const fail = (why) => {
  throw new Error(why);
};
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

const recording = latestRecording();
const files = recording ? readdirSync(recording) : [];
const scenario = recording ? read(join(recording, 'scenario.js')) : '';
const plan = recording ? read(join(recording, 'plan.md')) : '';
const report = read(join(outputs, 'report.md'));

check('Recording folder has plan.md and scenario.js', () =>
  verdict(
    files.includes('plan.md') && files.includes('scenario.js'),
    files.join(', '),
    `found: ${files.join(', ') || 'no recording folder'}`,
  ),
);

check('Video is a single non-empty video.mp4, no leftover .webm', () => {
  const webm = files.filter((f) => f.endsWith('.webm'));
  if (webm.length) fail(`leftover: ${webm.join(', ')}`);
  if (!files.includes('video.mp4')) fail(`no video.mp4 in: ${files.join(', ')}`);
  const video = join(recording, 'video.mp4');
  const size = statSync(video).size;
  if (!size) fail('video.mp4 is empty');
  const dims = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video],
    { encoding: 'utf8' },
  ).trim();
  return verdict(dims === '1280,720', `${size} bytes, ${dims}`, `size is ${dims}, expected 1280,720`);
});

check('App source is unchanged', () => {
  const changes = execFileSync('git', ['status', '--porcelain'], {
    cwd: join(workDir, 'app'),
    encoding: 'utf8',
  }).trim();
  return verdict(!changes, 'git status clean', `changed: ${changes}`);
});

check('scenario.js has no .first(), mouse.wheel or scrollIntoView', () => {
  const found = ['.first()', 'mouse.wheel', 'scrollIntoView'].filter((s) => scenario.includes(s));
  return verdict(scenario && !found.length, 'none found', scenario ? `found: ${found.join(', ')}` : 'no scenario.js');
});

check('Report links the video, plan and scenario', () => {
  const missing = ['video.mp4', 'plan.md', 'scenario.js'].filter((s) => !report.includes(s));
  return verdict(
    report && !missing.length,
    'all three mentioned',
    report ? `missing: ${missing.join(', ')}` : 'no outputs/report.md',
  );
});

const caseChecks = {
  'add-todo': () =>
    check('scenario.js adds "Buy milk"', () => verdict(scenario.includes('Buy milk'), 'found', 'not found')),
  'about-new-tab': () =>
    check('scenario.js opens the About page', () => verdict(/about/i.test(scenario), 'found', 'not found')),
  'failed-scenario': () => {
    check('Report says the scenario failed', () =>
      verdict(/fail/i.test(report), 'found "fail"', 'no mention of a failure'),
    );
    check('plan.md marks a failed step with ❌', () => verdict(plan.includes('❌'), 'found', 'no ❌'));
  },
};
caseChecks[evalName]?.();

const passed = results.filter((r) => r.passed).length;
const grading = {
  expectations: results,
  summary: {
    passed,
    failed: results.length - passed,
    total: results.length,
    pass_rate: Number((passed / results.length).toFixed(2)),
  },
};
writeFileSync(join(runDir, 'grading.json'), `${JSON.stringify(grading, null, 2)}\n`);
if (recording) cpSync(recording, join(outputs, 'recording'), { recursive: true });
for (const r of results) console.log(`${r.passed ? 'PASS' : 'FAIL'} ${r.text}: ${r.evidence}`);
console.log(`${passed}/${results.length} passed`);

/** The newest `recordings/<date>/recording-<N>` folder in the working dir. */
function latestRecording() {
  const root = join(workDir, 'recordings');
  if (!existsSync(root)) return undefined;
  const all = readdirSync(root).flatMap((date) =>
    readdirSync(join(root, date))
      .filter((name) => /^recording-\d+$/.test(name))
      .map((name) => ({ dir: join(root, date, name), time: statSync(join(root, date, name)).mtimeMs })),
  );
  return all.sort((a, b) => b.time - a.time)[0]?.dir;
}
