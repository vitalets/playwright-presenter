/** Checks that the fixture database has exactly `config.todos` active to-dos. */

import { readFileSync } from 'node:fs';
import { type AssertionContext, findFile, result } from './helpers.ts';

export default function db(
  _output: string,
  { config, vars }: AssertionContext<{ todos: number }, { storageDir: string }>,
) {
  const file = findFile(vars.storageDir, 'db.json');
  if (!file) return result(false, 'Missing the to-do database');

  const { todos } = JSON.parse(readFileSync(file, 'utf8')) as { todos: { deletedAt?: string }[] };
  const active = todos.filter((todo) => todo.deletedAt === undefined).length;
  return result(active === config.todos, `Expected ${config.todos} active to-dos, found ${active}`);
}
