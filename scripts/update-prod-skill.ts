/**
 * Releases the dev skill: rebuilds the bundle, replaces `skills/playwright-presenter` (what `npx skills add`
 * installs) with a copy of `skills-dev/playwright-presenter`, and sets `metadata.version` in the released `SKILL.md`
 * to today's date. It doesn't commit: review the changes in `skills/` and commit them yourself.
 */

import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeBundle } from './bundle.ts';

const root = new URL('../', import.meta.url);
const devSkill = fileURLToPath(new URL('skills-dev/playwright-presenter', root));
const releasedSkill = fileURLToPath(new URL('skills/playwright-presenter', root));

await writeBundle();
rmSync(releasedSkill, { recursive: true, force: true });
cpSync(devSkill, releasedSkill, { recursive: true });

const version = formatDate(new Date());
const skillMd = `${releasedSkill}/SKILL.md`;
writeFileSync(skillMd, setVersion(readFileSync(skillMd, 'utf8'), version));
console.log(`Released ${devSkill} to ${releasedSkill}, version "${version}".`);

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
