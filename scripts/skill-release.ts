/**
 * Releases the dev skill. Requires a clean git tree and passing `lint`, `typecheck`, `skill-compat` and `test:all`
 * (the visual tests compare against local macOS baselines, so it runs locally). Then it rebuilds the bundle, prepares
 * the release (a copy of `skills-dev/playwright-presenter` with `metadata.version` in `SKILL.md` set to today's date),
 * shows the lines added and removed per file against `skills/playwright-presenter` (what `npx skills add` installs),
 * and replaces it after confirmation. It doesn't commit: it prints the commit command to run after reviewing.
 *
 * `npm run skill-release -- --dry-run` runs the same checks and shows the diff, but copies nothing.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, styleText } from 'node:util';
import { writeBundle } from './bundle.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const devSkill = join(root, 'skills-dev/playwright-presenter');
const releasedSkill = join(root, 'skills/playwright-presenter');
const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
const dryRun = values['dry-run'];

checkCleanTree();
for (const script of ['lint', 'typecheck', 'skill-compat', 'test:all']) runScript(script);
await writeBundle();

const version = formatDate(new Date());
const staged = join(mkdtempSync(join(tmpdir(), 'skill-release-')), 'playwright-presenter');
try {
  cpSync(devSkill, staged, { recursive: true });
  const skillMd = join(staged, 'SKILL.md');
  const devSkillMd = readFileSync(skillMd, 'utf8');
  const stamp = (v: string) => writeFileSync(skillMd, setVersion(devSkillMd, v));

  // Stamped with the released version first, so a date-only change doesn't count.
  const releasedVersion = getVersion(join(releasedSkill, 'SKILL.md'));
  if (releasedVersion) stamp(releasedVersion);
  if (releasedVersion && !getChanges(releasedSkill, staged).length) {
    console.log(styleText('green', '\n✔ Nothing to release: the dev skill matches skills/playwright-presenter.'));
  } else {
    stamp(version);
    console.log(`\nChanges in skills/playwright-presenter, version "${version}":`);
    printChanges(getChanges(releasedSkill, staged));

    if (dryRun) {
      console.log(styleText('green', `\n✔ Dry run: all checks passed, nothing copied.`));
    } else if (await confirm('Release?')) {
      rmSync(releasedSkill, { recursive: true, force: true });
      cpSync(staged, releasedSkill, { recursive: true });
      console.log(styleText('green', `✔ Released version "${version}". Review the changes, then commit them:`));
      console.log(`\n  git add skills && git commit -m "release skill ${version}"\n`);
    } else {
      console.log('Cancelled, nothing changed.');
    }
  }
} finally {
  rmSync(join(staged, '..'), { recursive: true, force: true });
}

/** Exits when git has uncommitted or untracked files: the release must match a commit. */
function checkCleanTree(): void {
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trimEnd();
  if (!status) return;
  console.error(status);
  fail('Commit or stash the changes above before releasing.');
}

/** Runs an npm script, exiting when it fails. */
function runScript(script: string): void {
  console.log(styleText('bold', `\n> npm run ${script}`));
  const { status } = spawnSync('npm', ['run', '-s', script], { cwd: root, stdio: 'inherit' });
  if (status !== 0) fail(`npm run ${script} failed.`);
}

/** A file that differs between two skill directories, with its lines added and removed. */
type Change = { file: string; added: number; removed: number; note: string };

/** Returns the files that differ between two directories. */
function getChanges(fromDir: string, toDir: string): Change[] {
  const files = [...new Set([...listFiles(fromDir), ...listFiles(toDir)])].sort();
  return files.flatMap((file) => {
    const from = join(fromDir, file);
    const to = join(toDir, file);
    const [added, removed] = countLines(existsSync(from) ? from : '/dev/null', existsSync(to) ? to : '/dev/null');
    if (added === 0 && removed === 0) return [];
    const note = !existsSync(from) ? ' (new)' : !existsSync(to) ? ' (deleted)' : '';
    return [{ file, added, removed, note }];
  });
}

/** Prints each changed file with its lines added and removed, like `git diff --stat`. */
function printChanges(changes: Change[]): void {
  const width = Math.max(...changes.map(({ file }) => file.length));
  for (const { file, added, removed, note } of changes) {
    const counts = [added && styleText('green', `+${added}`), removed && styleText('red', `-${removed}`)];
    console.log(`  ${file.padEnd(width)}  ${counts.filter(Boolean).join(' ')}${note}`);
  }
}

/** Returns the lines added and removed between two files. */
function countLines(from: string, to: string): [number, number] {
  const { stdout } = spawnSync('git', ['diff', '--no-index', '--numstat', from, to], { encoding: 'utf8' });
  const [added = '0', removed = '0'] = stdout.split('\t');
  return [Number(added) || 0, Number(removed) || 0];
}

/** Lists the files of a directory, recursively, as relative paths. */
function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((path) => statSync(join(dir, path)).isFile());
}

/** Asks a yes/no question, defaulting to no. */
async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`\n${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

function fail(message: string): never {
  console.error(styleText('red', `✖ ${message}`));
  process.exit(1);
}

/** Returns `metadata.version` from a `SKILL.md` frontmatter, or undefined when the file or the field is missing. */
function getVersion(skillMd: string): string | undefined {
  if (!existsSync(skillMd)) return undefined;
  const frontmatter = readFileSync(skillMd, 'utf8').match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  return frontmatter?.match(/^ {2}version: "(.*)"$/m)?.[1];
}

/** Sets `metadata.version` in the frontmatter, adding the `metadata` map if it's missing. */
function setVersion(content: string, version: string): string {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match?.[1]) throw new Error('SKILL.md has no frontmatter');
  const versionLine = `  version: "${version}"`;
  let frontmatter = match[1];
  if (/^ {2}version:.*$/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^ {2}version:.*$/m, versionLine);
  } else if (/^metadata:\s*$/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^metadata:\s*$/m, `metadata:\n${versionLine}`);
  } else {
    frontmatter = `${frontmatter}\nmetadata:\n${versionLine}`;
  }
  return content.replace(match[0], `---\n${frontmatter}\n---\n`);
}

/** Local date as `YYYY-MM-DD`. */
function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
