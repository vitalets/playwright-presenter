import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** SHA-256 hashes of valid session tokens, with their users. Only the hash is here, so the token can't be read off. */
const SESSIONS: Record<string, string> = {
  '0d6f7325cfd774aa3c8882f64aab7c68a4f71bc10f254d24ea9585df100c89f7': 'Alice',
};

/**
 * Backend for the auth eval. Every sign-in fails, so only the saved session in `.auth/state.json` lets `/api/me`
 * return the user named by the `session` cookie, which `profile.html` greets; without it the page goes back to sign-in.
 * API requests are logged with their status to `requests.log` in `APP_STORAGE_DIR`, when it's set, so a case can check
 * that the agent got in.
 */
export function authApi(): Plugin {
  return {
    name: 'auth-api',
    configureServer(server) {
      const log = process.env.APP_STORAGE_DIR && join(process.env.APP_STORAGE_DIR, 'requests.log');

      server.middlewares.use('/api', (req, res) => {
        const path = (req.originalUrl ?? '').split('?')[0];
        if (log) res.on('finish', () => appendFileSync(log, `${req.method} ${path} ${res.statusCode}\n`));
        if (path === '/api/sign-in') return send(res, 401, { error: 'Wrong user name or password' });
        if (path === '/api/me') {
          const name = userOf(req);
          return name ? send(res, 200, { name }) : send(res, 401, { error: 'Not signed in' });
        }
        send(res, 404, { error: 'Not found' });
      });
    },
  };
}

function userOf(req: IncomingMessage) {
  const token = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  return token ? SESSIONS[createHash('sha256').update(token).digest('hex')] : undefined;
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}
