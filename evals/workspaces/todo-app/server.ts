import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/** The harness creates a temporary directory for each workspace. */
const root = dirname(import.meta.dirname);
const isEval = basename(root).startsWith('presenter-eval-');

type Todo = { id: number; title: string; done: boolean };
type StoredTodo = Todo & { deletedAt?: string };

/**
 * Todos persist across server restarts. A case can put a bug or a style change in place of a placeholder here or in
 * `src/style.css` with its `patch` var (see `evals/lib/workspace.ts`).
 */
export function todosApi(): Plugin {
  return {
    name: 'todos-api',
    configureServer(server) {
      const storageDir = isEval ? join(root, 'debug') : import.meta.dirname;
      const db = new TodosDb(join(storageDir, 'db.json'));
      const logger = isEval ? new Logger(join(storageDir, 'requests.log')) : undefined;

      const getTodos = (res: ServerResponse) => {
        // PLACEHOLDER_GET_TODOS
        return send(res, 200, db.list());
      };

      /** With `skipDuplicate` (an imported todo), a title already on the list answers 200 with the existing todo. */
      const postTodo = async (req: IncomingMessage, res: ServerResponse) => {
        const body = await readJson(req);
        const title = String(body.title ?? '').trim();
        if (!title) return send(res, 400, { error: 'Title is required' });
        // PLACEHOLDER_POST_TODO
        const normalizedTitle = title.toLowerCase();
        const existing = db.list().find((todo) => todo.title.toLowerCase() === normalizedTitle);
        if (existing) {
          if (body.skipDuplicate) return send(res, 200, existing);
          return send(res, 409, { error: `'${title}' is already on the list` });
        }
        return send(res, 201, db.insert({ title, done: false }));
      };

      const deleteTodo = (id: string, res: ServerResponse) => {
        if (!db.delete(Number(id))) return send(res, 404, { error: `Todo ${id} not found` });
        return send(res, 204);
      };

      server.middlewares.use('/api/todos', async (req, res) => {
        const url = req.originalUrl ?? req.url;
        res.on('finish', () => logger?.log(req.method, url, res.statusCode));
        if (req.method === 'GET') return getTodos(res);
        if (req.method === 'POST' && req.url === '/restore') {
          const body = await readJson(req).catch(() => undefined);
          const id = body?.id;
          if (!Number.isSafeInteger(id) || id < 1) return send(res, 400, { error: 'A valid todo ID is required' });
          const todo = db.restore(id);
          if (!todo) return send(res, 404);
          return send(res, 200, todo);
        }
        if (req.method === 'POST' && req.url === '/') return postTodo(req, res);
        if (req.method === 'DELETE') return deleteTodo(req.url?.slice(1) ?? '', res);
        send(res, 405, { error: 'Method not allowed' });
      });
    },
  };
}

/**
 * Todos as `{ lastId, todos }`, kept in a JSON file that every change rewrites. New
 * todos get the ID after `lastId`, so an ID is never reused, even after its todo is deleted.
 */
class TodosDb {
  private readonly file: string;
  private readonly data: { lastId: number; todos: StoredTodo[] };

  constructor(file: string) {
    this.file = file;
    this.data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { lastId: 0, todos: [] };
  }

  list(): readonly Todo[] {
    return this.data.todos.filter((todo) => todo.deletedAt === undefined);
  }

  insert(fields: Omit<Todo, 'id'>): Todo {
    const todo = { id: ++this.data.lastId, ...fields };
    this.data.todos.push(todo);
    this.save();
    return todo;
  }

  /** Returns the updated todo, or nothing when there is none with this ID. */
  update(id: number, fields: Partial<Omit<Todo, 'id'>>): Todo | undefined {
    const todo = this.list().find((item) => item.id === id);
    if (!todo) return;
    Object.assign(todo, fields);
    this.save();
    return todo;
  }

  /** Marks an active todo as deleted and returns whether it was found. */
  delete(id: number): boolean {
    const todo = this.data.todos.find((item) => item.id === id && item.deletedAt === undefined);
    if (!todo) return false;
    todo.deletedAt = new Date().toISOString();
    this.save();
    return true;
  }

  /** Restores the deleted record with its original ID. */
  restore(id: number): Todo | undefined {
    const todo = this.data.todos.find((item) => item.id === id && item.deletedAt !== undefined);
    if (!todo) return;
    delete todo.deletedAt;
    this.save();
    return todo;
  }

  private save() {
    writeFileSync(this.file, `${JSON.stringify(this.data, null, 2)}\n`);
  }
}

/** Appends API requests and status codes to a log file kept across server restarts. */
class Logger {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  log(method: string | undefined, url: string | undefined, status: number) {
    const normalizedUrl = url?.replace(/^([^?]*?)\/+(?=\?|$)/, '$1');
    appendFileSync(this.file, `${method} ${normalizedUrl} ${status}\n`);
  }
}

/** Sends a JSON response, or an empty one without a body. */
function send(res: ServerResponse, status: number, body?: unknown) {
  res.statusCode = status;
  if (body === undefined) return res.end();
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}
