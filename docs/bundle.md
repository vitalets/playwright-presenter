# Single-file bundle

`npm run bundle` builds `dist-bundle/presenter.js` for `playwright-cli run-code` and MCP's `browser_run_code_unsafe`.
It also copies the bundle to the dev skill's `scripts/presenter-lib.js`.

They evaluate it in a `vm` context with only `page` and a fixed list of globals (`exposedGlobals` in
`playwright-core/lib/coreBundle.js`: timers, `URL`, `fetch`, `Buffer`, `crypto` and a few more). There's no `process`,
`require`, `window` or `document`. A name outside that list only fails when the code using it runs, so the checks are:

- **`npm run build`**: [`tsconfig.build.json`](../tsconfig.build.json) sets `"types": []`, so Node globals like
  `process` in `src/` don't typecheck. Browser globals still do, since `page.evaluate` callbacks need the DOM types.
- **`npm run test:bundle`** runs [`test/bundle/pw-cli-run.spec.ts`](../test/bundle/pw-cli-run.spec.ts) with `node:test`.
  The test builds the bundle from `src/`, loads it with `playwright-core cli run-code` (the same command as
  `playwright-cli run-code`), and exercises the helpers. It catches anything the helpers reach, including browser
  globals and code from dependencies, and follows Playwright's list as it changes.

esbuild can't do this check: it doesn't report undeclared names, and `platform: 'browser'` changes only how imports
resolve. Node built-in imports (`node:fs`) already fail to resolve under `platform: 'neutral'`.

`@playwright/cli` isn't a dev dependency: it pins an alpha `playwright`, which npm hoists over the one
`@playwright/test` uses, and the test runner then refuses to load the specs.
