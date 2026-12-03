/**
 * Builds the fixture dirs promptfoo's `copy_working_dir` copies for each run: `fixtures/<skill>/` holds the app and
 * a real copy of the skill (the copy rejects links that point outside the fixture).
 *
 *   node prepare-fixtures.mjs
 */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareWorkDir } from '../prepare-run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const skills = { new_skill: 'skills-dev/playwright-presenter', old_skill: 'skills/playwright-presenter' };

for (const [name, skill] of Object.entries(skills)) {
  prepareWorkDir(join(here, '../..', skill), join(here, 'fixtures', name));
}
