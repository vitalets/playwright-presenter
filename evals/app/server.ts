import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

type Todo = { id: number; title: string; done: boolean };

/** In-memory backend for the evals. Restart the dev server to reset todos and IDs. */
export function todosApi(): Plugin {
  const todos: Todo[] = [];
  let nextId = 1;
  /** Keep `?empty-after-first` for the failed-scenario eval, which simulates a list disappearing after exploration. */
  let emptyAfterFirstServed = false;

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };
  const readJson = async (req: IncomingMessage) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    return JSON.parse(raw || '{}');
  };

  return {
    name: 'todos-api',
    configureServer(server) {
      server.middlewares.use('/api/todos', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (req.method === 'GET') {
          if (url.searchParams.has('empty-after-first')) {
            if (emptyAfterFirstServed) return send(res, 200, []);
            emptyAfterFirstServed = true;
          }
          return send(res, 200, todos);
        }
        if (req.method === 'POST') {
          const title = String((await readJson(req)).title ?? '').trim();
          if (!title) return send(res, 400, { error: 'Title is required' });
          if (url.searchParams.has('adding-fails')) {
            return send(res, 500, { error: 'Could not add todo. Please try again.' });
          }
          const normalizedTitle = title.toLowerCase();
          if (todos.some((todo) => todo.title.toLowerCase() === normalizedTitle)) {
            return send(res, 409, { error: `'${title}' is already on the list` });
          }
          const todo = { id: nextId++, title, done: false };
          todos.push(todo);
          return send(res, 201, todo);
        }
        send(res, 405, { error: 'Method not allowed' });
      });
    },
  };
}
