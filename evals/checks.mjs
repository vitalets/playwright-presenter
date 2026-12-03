/**
 * Cheap, deterministic checks of one eval run, shared by every runner (`check-run.mjs`, promptfoo). Checks only what
 * the skill controls: the files it must produce, the app left untouched, scenario rules and the report. The video is
 * only checked for its size and format, not its content.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Runs the checks on a prepared working dir after the agent finished.
 * `report` is the agent's final report; `evalName` selects the case-specific checks.
 * Returns `{ text, passed, evidence }` per check.
 */
export function runChecks({ workDir, report, evalName }) {
  const results = [];
  const check = (text, fn) => {
    try {
      const evidence = fn();
      results.push({ text, passed: evidence !== false && evidence !== null, evidence: String(evidence) });
    } catch (e) {
      results.push({ text, passed: false, evidence: e.message });
    }
  };
  /** Returns `evidence` when `ok`, otherwise throws `why`. */
  const verdict = (ok, evidence, why) => {
    if (!ok) throw new Error(why);
    return evidence;
  };

  const recording = latestRecording(workDir);
  const files = recording ? readdirSync(recording) : [];
  const scenario = recording ? read(join(recording, 'scenario.js')) : '';
  const plan = recording ? read(join(recording, 'plan.md')) : '';

  check('Recording folder has plan.md and scenario.js', () =>
    verdict(
      files.includes('plan.md') && files.includes('scenario.js'),
      files.join(', '),
      `found: ${files.join(', ') || 'no recording folder'}`,
    ),
  );

  check('Video is a single non-empty video.mp4, no leftover .webm', () => {
    const webm = files.filter((f) => f.endsWith('.webm'));
    if (webm.length) throw new Error(`leftover: ${webm.join(', ')}`);
    if (!files.includes('video.mp4')) throw new Error(`no video.mp4 in: ${files.join(', ')}`);
    const video = join(recording, 'video.mp4');
    const size = statSync(video).size;
    if (!size) throw new Error('video.mp4 is empty');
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
      report ? `missing: ${missing.join(', ')}` : 'no report',
    );
  });

  if (evalName === 'add-todo') {
    check('scenario.js adds "Buy milk"', () => verdict(scenario.includes('Buy milk'), 'found', 'not found'));
  } else if (evalName === 'about-new-tab') {
    check('scenario.js opens the About page', () => verdict(/about/i.test(scenario), 'found', 'not found'));
  } else if (evalName === 'failed-scenario') {
    check('Report says the scenario failed', () =>
      verdict(/fail/i.test(report), 'found "fail"', 'no mention of a failure'),
    );
    check('plan.md marks a failed step with ❌', () => verdict(plan.includes('❌'), 'found', 'no ❌'));
  }

  return results;
}

/** The newest `recordings/<date>/recording-<N>` folder in the working dir. */
export function latestRecording(workDir) {
  const root = join(workDir, 'recordings');
  if (!existsSync(root)) return undefined;
  const all = readdirSync(root).flatMap((date) =>
    readdirSync(join(root, date))
      .filter((name) => /^recording-\d+$/.test(name))
      .map((name) => ({ dir: join(root, date, name), time: statSync(join(root, date, name)).mtimeMs })),
  );
  return all.sort((a, b) => b.time - a.time)[0]?.dir;
}

function read(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}
