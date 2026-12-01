import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

// In-memory backend for the evals. State lives as long as the dev server, so it outlives a browser session,
// the way a real backend does. Restart the server to reset it.
export function todosApi(): Plugin {
  const seeds = [
    { id: 1, title: 'Buy milk', done: false },
    { id: 2, title: 'Book dentist appointment', done: true },
    { id: 3, title: 'Water the plants', done: false },
  ];
  // Titles accepted since the server started: adding one again is rejected, like a unique name in a real app.
  const added = new Set(seeds.map((t) => t.title.toLowerCase()));
  let nextId = seeds.length + 1;
  // `?empty-after-first`: the todos load only on the first such request, then the list comes back empty.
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
          return send(res, 200, seeds);
        }
        if (req.method === 'POST') {
          const title = String((await readJson(req)).title ?? '').trim();
          if (!title) return send(res, 400, { error: 'Title is required' });
          if (added.has(title.toLowerCase())) return send(res, 409, { error: `'${title}' is already on the list` });
          added.add(title.toLowerCase());
          return send(res, 201, { id: nextId++, title, done: false });
        }
        send(res, 405, { error: 'Method not allowed' });
      });
    },
  };
}
