/**
 * Checks that the skill text refers only to presenter methods that exist. It reads the public methods of `Presenter`
 * in `src/index.ts`, collects the methods the skill's Markdown files mention (`presenter.name(` calls and
 * `` ## `name(` `` headings), and fails on a mention of a method that doesn't exist. It also lists the methods the text
 * never mentions. Checks the dev skill, `skills-dev/playwright-presenter`. Run with `npm run skill-compat`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const skillDir = join(root, 'skills-dev/playwright-presenter');

/** A method name the skill text mentions, and where. */
type Mention = { name: string; file: string; line: number };

const methods = getPresenterMethods(join(root, 'src/index.ts'));
const mentions = getMentions(skillDir);

const unknown = mentions.filter((m) => !methods.includes(m.name));
const unmentioned = methods.filter((name) => !mentions.some((m) => m.name === name));

console.log(`Presenter methods: ${methods.join(', ')}.`);
console.log(`Checked ${mentions.length} mentions in ${relative(root, skillDir)}.`);
if (unmentioned.length) console.log(`Never mentioned: ${unmentioned.join(', ')}.`);
for (const m of unknown) console.error(`${relative(root, m.file)}:${m.line}: unknown method "${m.name}"`);
if (unknown.length) {
  console.error(styleText('red', `✖ ${unknown.length} mention(s) of unknown methods.`));
  process.exit(1);
}
console.log(styleText('green', '✔ All mentioned methods exist.'));

/** Returns the public method names of the `Presenter` class. */
function getPresenterMethods(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  const presenter = source.statements.find(
    (node): node is ts.ClassDeclaration => ts.isClassDeclaration(node) && node.name?.text === 'Presenter',
  );
  if (!presenter) throw new Error(`No Presenter class in ${file}`);
  const isPrivate = (member: ts.ClassElement) =>
    ts.getCombinedModifierFlags(member as ts.Declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected);
  return presenter.members
    .filter((member) => ts.isMethodDeclaration(member) && ts.isIdentifier(member.name) && !isPrivate(member))
    .map((member) => (member.name as ts.Identifier).text);
}

/** Collects the method mentions from every Markdown file of the skill. */
function getMentions(dir: string): Mention[] {
  const patterns = [/\bpresenter\.([A-Za-z_$][\w$]*)\s*\(/g, /^#+ `([A-Za-z_$][\w$]*)\(/gm];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.md'))
    .flatMap((path) => {
      const file = join(dir, path);
      const text = readFileSync(file, 'utf8');
      return patterns.flatMap((pattern) =>
        [...text.matchAll(pattern)].map((match) => ({
          name: match[1] as string,
          file,
          line: text.slice(0, match.index).split('\n').length,
        })),
      );
    });
}
