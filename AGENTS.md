# Agent notes

## Running tests

Run only the tests your change touches: one spec file, narrowed with `-g` to the affected tests.

```bash
npx playwright test test/caption-positioning.spec.ts -g "right"
```

Each visual test plays the presenter's real-time animation (5–10s per test), so the full suite is slow. Run it only
when the user asks for it.

Visual tests compare screenshots against baselines in `test-snapshots/`, which are macOS-only and gitignored. After a
change that alters a highlight on purpose, update only the affected baselines (`--update-snapshots` on the same focused
command), then view the new PNGs to confirm they show the intended result.

## Evals

Run the evals in `evals/` (recording videos with the skill) only when the user explicitly asks: they are slow and
leave recordings behind.

## Adding tests

Always ask the user to confirm before you add a new test file, or a new type of test to an existing file (e.g. a
non-visual or unit test in a visual spec). Say what it would cover and why. Adding a test of the same type to an
existing file needs no confirmation.

## Bundle

Never run `npm run copy-to-skill` unless the user explicitly asks: the skill's `scripts/presenter.js` and
`scripts/post-process.mjs` are updated only on request. When you need a built bundle, run `npm run bundle` and use
`dist-bundle/presenter.js`.

## post-process

Edit `scripts/post-process.mjs`, never the skill's copy in `skills/playwright-presenter/scripts/`:
`npm run copy-to-skill` copies it there. Run it from `scripts/` to try a change.

## Utils

Put generic helpers that don't depend on the stage or Playwright (string formatting, small pure functions) in
`src/utils.ts`, not inline in the module that first needs them.

## In-page code

Never extract code that runs in the page into a separate function passed by name (e.g.
`page.evaluate(topInsetInPage)`). Write it inline in the `evaluate` / `evaluateAll` call, inside a helper that takes the
page or locator and returns the result (e.g. `topInset()`, `isPositionFixed(locator)`), so callers never call
`evaluate` themselves.

## Comments

Write comments on files and declarations (functions, constants, types, fields) as JSDoc: `/** … */`, on one line when
it fits in 120 columns. A file's own description is a `/** … */` block at the top. Keep `//` only for short remarks on
statements inside function bodies, where JSDoc doesn't attach to anything.
