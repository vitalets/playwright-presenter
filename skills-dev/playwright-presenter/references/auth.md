# Auth

Read this when the app needs sign-in. The goal is a browser that's already signed in when recording starts, so the
video shows the app, not the sign-in. Sign in after `open` and before `video-start`, with plain Playwright, not
the presenter helpers.

## Ways to sign in

Use what the caller gives; otherwise find what the project uses (below). Common forms:

- **Storage state file** (cookies and local storage of a signed-in browser): the primary way with `playwright-cli`.
  Run `playwright-cli state-load <file>` before the first `goto`.
- **Test user credentials** (user name and password, often in env vars): `goto` the app, `snapshot`, fill the
  sign-in form and submit it, then wait until the app shows. Let the shell expand the variables, and discard the
  output, because `fill` echoes the typed value:
  `playwright-cli fill <ref> "$TEST_PASSWORD" > /dev/null`. `run-code` can't read env vars: it has no `process`.
- **Preloaded**: the browser already starts signed in (e.g. a persistent profile). Just open the app.
- **The user's signed-in browser**: copy only the app's session out of the user's own Chrome, then record in a
  clean browser. See "Reuse the user's signed-in browser".
- **Token, cookie or header**: set it before the first `goto`, e.g. with `playwright-cli cookie-set` or
  `localstorage-set`, or with `page.context().addCookies()` / `setExtraHTTPHeaders()` in `run-code`.
- **Auth bypass** in dev or test mode (an env flag, a mock user): start the app with it.

After signing in any other way, save the state with `playwright-cli state-save <file>` (outside the output dir, which
gets shared, and the repository) and `state-load` it after resetting the page or opening a new browser, so you sign in
only once.

## Finding how the project signs in

When the caller gave no auth, its end-to-end tests usually solve this, so reuse their way rather than inventing
one. Look, in this order, at:

- the Playwright config: `storageState`, `globalSetup`, setup projects (`dependencies`, `*.setup.ts`);
- auth fixtures and helpers in the test folders (search for `storageState`, `signIn`, `login`, `auth`);
- the env var names they read (credentials, test users, tokens, auth bypass flags) and where they're set: `.env*`
  files, the dev script, the README.

An existing storage state file that's still fresh can be loaded as is. Otherwise run the project's setup project
or sign-in helper, or repeat its requests or form steps with `playwright-cli`.

## Reuse the user's signed-in browser

Offer this when signing in needs a person (e.g. single sign-on or a second factor) and the user would rather not
sign in again, or when they ask for it. Attaching gives you every tab and site of their browser, so **ask the user
before attaching**, and attach only to copy the session: never record in their browser. Recording there would drive
their window (resize it, open tabs), and the presenter's overlays aren't tested over CDP.

**Find the endpoint.** Chrome shares it in one of these ways:

- Started with `--remote-debugging-port=<port>`: use `http://127.0.0.1:<port>`.
- Remote debugging switched on at `chrome://inspect/#remote-debugging` (Chrome 144+, no flag): Chrome answers only
  over WebSocket, so `http://…/json/version` returns 404 or nothing. Its `DevToolsActivePort` file in the profile
  folder (on macOS `~/Library/Application Support/Google/Chrome/DevToolsActivePort`) holds the port on the first line
  and the path on the second: use `ws://127.0.0.1:<port><path>`. When a sandbox can't read the file, find the port
  Chrome listens on, `lsof -nP -iTCP -sTCP:LISTEN -a -p <chrome pids>`, and try
  `ws://127.0.0.1:<port>/devtools/browser`.
- With the Playwright extension installed in their Chrome, `playwright-cli attach --extension` works instead of
  `--cdp`.

When none of these works, ask the user to switch on remote debugging, or use another way to sign in.

**Copy the session.** `state-save` saves the cookies of every site in their profile, and `run-code` can't filter
them (it has no `fs`), so save to a temporary file and cut it down to the app's origin with
`<skill-dir>/scripts/save-origin-state.mjs`. It keeps that origin's cookies (including parent-domain and chunked
ones) and local storage, writes its output with mode 600, deletes the full file, and prints only cookie names. Keep
both files outside the output dir: in a temporary folder (`mktemp -d`), or inside the repository only in a folder
`git check-ignore -q <folder>` confirms is ignored. Use a named session, so the commands never reach another browser:

```bash
umask 077
playwright-cli attach --cdp <endpoint> --session mine
playwright-cli -s=mine state-save <tmp>/full-state.json
node <skill-dir>/scripts/save-origin-state.mjs <tmp>/full-state.json <app origin> <tmp>/app-state.json
playwright-cli -s=mine detach
```

Always `detach`, never `close`: `close` may close the user's browser. Then `open` a fresh browser, `state-load
<tmp>/app-state.json` and verify (below) before recording. Delete the state file when the run ends.

`attach` prints every open tab of the user (e.g. their mail): never repeat that list, cookie values or tokens in
anything you write, record or report.

## Verify

After signing in and `goto`, the page is the app, not a sign-in page. Check this before recording. When the app has a
session endpoint, you can also fetch it with `page.request` in `run-code` and return only a boolean (e.g. whether it
names a user), never the response.

## Secrets

Credentials and tokens stay secret: pass them through env vars, never print them, write them into the scenario
file, or show them in the video. When the project gives no way to sign in without a person (e.g. single sign-on
with a second factor), offer to reuse their signed-in browser (see "Reuse the user's signed-in browser"), or ask
them to sign in in the opened browser and then save the state, or to provide a storage state file or test
credentials.
