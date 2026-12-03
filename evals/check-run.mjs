/**
 * Grades one eval run of the skill-creator runner: runs the shared checks (`checks.mjs`) and writes
 * `<run-dir>/grading.json` in skill-creator's format.
 *
 *   node evals/check-run.mjs <run-dir> <eval-name>
 *
 * Expects the subagent's final report in `<run-dir>/outputs/report.md`. Copies the run's recording into `outputs/`.
 */

import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { latestRecording, runChecks } from './checks.mjs';
import { workDirOf } from './prepare-run.mjs';

const [runDirArg, evalName] = process.argv.slice(2);
if (!runDirArg || !evalName) {
  console.error('Usage: node evals/check-run.mjs <run-dir> <eval-name>');
  process.exit(1);
}
const runDir = resolve(runDirArg);
const workDir = workDirOf(runDir);
const reportFile = join(runDir, 'outputs/report.md');
const report = existsSync(reportFile) ? readFileSync(reportFile, 'utf8') : '';

const results = runChecks({ workDir, report, evalName });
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
const recording = latestRecording(workDir);
if (recording) cpSync(recording, join(runDir, 'outputs/recording'), { recursive: true });
for (const r of results) console.log(`${r.passed ? 'PASS' : 'FAIL'} ${r.text}: ${r.evidence}`);
console.log(`${passed}/${results.length} passed`);
