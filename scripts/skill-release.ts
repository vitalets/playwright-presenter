/**
 * Releases the dev skill. Requires a clean git tree and passing `lint`, `typecheck` and `skill-compat`. Then it
 * rebuilds the bundle, prepares the release (a copy of `skills-dev/playwright-presenter` with `metadata.version` in
 * `SKILL.md` set to today's date), shows the lines added and removed per file against `skills/playwright-presenter`
 * (what `npx skills add` installs), and replaces it after confirmation. It doesn't commit: review the changes in
 * `skills/` and commit them yourself.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';
import { writeBundle } from './bundle.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const devSkill = join(root, 'skills-dev/playwright-presenter');
const releasedSkill = join(root, 'skills/playwright-presenter');

checkCleanTree();
for (const script of ['lint', 'typecheck', 'skill-compat']) runScript(script);
await writeBundle();

const version = formatDate(new Date());
const staged = join(mkdtempSync(join(tmpdir(), 'skill-release-')), 'playwright-presenter');
try {
  cpSync(devSkill, staged, { recursive: true });
  const skillMd = join(staged, 'SKILL.md');
  writeFileSync(skillMd, setVersion(readFileSync(skillMd, 'utf8'), version));

  console.log(`\nChanges in skills/playwright-presenter, version "${version}":`);
  printDiff(releasedSkill, staged);

  if (await confirm('Release?')) {
    rmSync(releasedSkill, { recursive: true, force: true });
    cpSync(staged, releasedSkill, { recursive: true });
    console.log(styleText('green', `✔ Released version "${version}". Review and commit skills/.`));
  } else {
    console.log('Cancelled, nothing changed.');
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

/** Prints each changed file with its lines added and removed, like `git diff --stat`. */
function printDiff(fromDir: string, toDir: string): void {
  const files = [...new Set([...listFiles(fromDir), ...listFiles(toDir)])].sort();
  const width = Math.max(...files.map((file) => file.length));
  let changed = 0;
  for (const file of files) {
    const from = join(fromDir, file);
    const to = join(toDir, file);
    const [added, removed] = countLines(existsSync(from) ? from : '/dev/null', existsSync(to) ? to : '/dev/null');
    if (added === 0 && removed === 0) continue;
    changed++;
    const note = !existsSync(from) ? ' (new)' : !existsSync(to) ? ' (deleted)' : '';
    const counts = [added && styleText('green', `+${added}`), removed && styleText('red', `-${removed}`)];
    console.log(`  ${file.padEnd(width)}  ${counts.filter(Boolean).join(' ')}${note}`);
  }
  if (!changed) console.log('  No changes.');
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
