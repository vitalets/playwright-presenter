import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { buildBundle } from '../../scripts/bundle.ts';

/** The Playwright Core binary includes the `playwright-cli` commands under `cli`. */
const playwrightBin = join(dirname(createRequire(import.meta.url).resolve('playwright-core/package.json')), 'cli.js');

/**
 * Loads the single-file build with the real `playwright-core cli run-code` (what `playwright-cli run-code` runs) and runs
 * the helpers through it. run-code evaluates the file in a `vm` context with only `page` and a few globals, so anything
 * Node-only or from outside `src/` that the helpers reach fails here. See `docs/bundle.md`.
 */
test('runs the bundle with playwright cli run-code', { timeout: 60_000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'pw-cli-run-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'presenter.js');
  await writeFile(file, await buildBundle());
  const cli = createPlaywrightCli(`pw-cli-run-${process.pid}`);
  try {
    await cli.run('open', '--idle-timeout=120000');
    await openMockedPage(cli, 'cards');
    const installed = await cli.runCode('--filename', file);
    assert.ok(typeof installed === 'string');
    assert.match(installed, /^Installed page\.presenter: /);
    assert.match(installed, /getActions\(\)/);
    assert.deepEqual(await cli.runCode('async (page) => page.presenter.getActions()'), []);
    const count = await cli.runCode(`async (page) => {
      const p = page.presenter;
      p.setOptions({ startPauseMs: 0, moveMs: 0, fadeMs: 0 });
      await p.highlightPageHeading('Todos page');
      await p.highlight(page.locator('.card'), 'Three todos');
      await p.hover(page.getByRole('heading', { level: 1 }), 'Heading');
      await p.click(page.getByRole('button', { name: 'Done' }), 'Mark as done');
      return await page.locator('#count').textContent();
    }`);
    assert.equal(count, '1');

    const hover = `() => page.presenter.hover(page.getByRole('heading', { level: 1 }))`;
    const steps = await cli.runCode(`async (page) => page.presenter.scenario(async (step) => {
      await step('Point at the heading', ${hover});
    })`);
    assert.deepEqual(steps, ['1. Point at the heading: Hovered.']);
    await assert.rejects(
      cli.runCode(`async (page) => page.presenter.scenario(async (step) => {
        await step('Point at the heading', ${hover});
        await step('Mark as done', async () => {}, async () => { throw new Error('expected 2 done, got 1'); });
      })`),
      /Error: Step 2 \(Mark as done\), check: expected 2 done, got 1\nPassed steps:\n1\. Point at the heading: Hovered\./,
    );

    const history = await cli.runCode(`async (page) => {
      const actions = page.presenter.getActions();
      const methods = actions.map(({ method }) => method);
      actions[0].caption = 'Changed locally';
      actions.pop();
      return { methods, caption: page.presenter.getActions()[0].caption, length: page.presenter.getActions().length };
    }`);
    assert.deepEqual(history, {
      methods: ['highlightPageHeading', 'highlight', 'hover', 'click', 'hover', 'hover'],
      caption: 'Todos page',
      length: 6,
    });

    // Loading the file again replaces the presenter.
    await cli.runCode('async (page) => { page.previous = page.presenter; }');
    await cli.runCode('--filename', file);
    assert.equal(await cli.runCode('async (page) => page.presenter !== page.previous'), true);
    assert.deepEqual(await cli.runCode('async (page) => page.presenter.getActions()'), []);
  } finally {
    await cli.run('close').catch(() => {});
  }
});

/**
 * The CLI turns every file chooser and dialog into a "modal state" that blocks later commands. The presenter takes
 * them over, so declared ones on a click and stray ones in a scenario leave the session usable.
 */
test('leaves no modal state after declared and undeclared choosers and dialogs', { timeout: 60_000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'pw-cli-upload-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'presenter.js');
  const todos = join(dir, 'todos.txt');
  await Promise.all([writeFile(file, await buildBundle()), writeFile(todos, 'Water the plants')]);
  const cli = createPlaywrightCli(`pw-cli-upload-${process.pid}`);
  const assertNoModalState = async () => assert.doesNotMatch(await cli.run('snapshot'), /Modal state/);
  try {
    await cli.run('open', '--idle-timeout=120000');
    await openMockedPage(cli, 'upload');
    await cli.runCode('--filename', file);
    const uploaded = await cli.runCode(`async (page) => {
      await page.presenter.click(page.locator('#import'), undefined, {
        dialog: { type: 'upload', files: ${JSON.stringify(todos)} },
      });
      return await page.locator('#result').textContent();
    }`);
    assert.equal(uploaded, 'import-input: todos.txt');
    await assertNoModalState();

    await assert.rejects(
      cli.runCode(`async (page) => page.presenter.scenario(async (step) => {
        await step('Press', () => page.locator('#add-images').click());
      })`),
      /Step 1 \(Press\), action: A file chooser opened/,
    );
    await assertNoModalState();

    await openMockedPage(cli, 'dialogs');
    await cli.runCode('--filename', file);
    const confirmed = await cli.runCode(`async (page) => {
      await page.presenter.click(page.locator('#confirm'), undefined, {
        dialog: { type: 'confirm', message: 'Delete all todos?', accept: true },
      });
      return await page.locator('#result').textContent();
    }`);
    assert.equal(confirmed, 'confirmed');
    await assert.rejects(
      cli.runCode(`async (page) => page.presenter.scenario(async (step) => {
        await step('Press', () => page.locator('#confirm').click());
      })`),
      /Step 1 \(Press\), action: An unexpected "confirm" dialog/,
    );
    await assertNoModalState();
  } finally {
    await cli.run('close').catch(() => {});
  }
});

/** Runs `playwright cli` commands in one named browser session. */
function createPlaywrightCli(session: string) {
  const run = async (...args: string[]): Promise<string> => {
    const { stdout } = await promisify(execFile)(process.execPath, [
      playwrightBin,
      'cli',
      `-s=${session}`,
      ...args,
    ]).catch((error: { stdout?: string; message: string }) => {
      throw new Error(error.stdout || error.message);
    });
    return stdout;
  };
  /** Returns the value the code returned, parsed from the `### Result` section. */
  const runCode = async (...args: string[]): Promise<unknown> => {
    const result = /^### Result\n([\s\S]*?)(?=\n### |$)/m.exec(await run('run-code', ...args));
    return result?.[1] ? JSON.parse(result[1]) : undefined;
  };
  return { run, runCode };
}

type PlaywrightCli = ReturnType<typeof createPlaywrightCli>;

/** Opens `test/pages/<name>.html`, served by a route mock at `http://example.test/`: the CLI blocks `file:` URLs. */
async function openMockedPage(cli: PlaywrightCli, name: string): Promise<void> {
  const html = await readFile(new URL(`../pages/${name}.html`, import.meta.url), 'utf8');
  await cli.runCode(`async (page) => {
    const body = ${JSON.stringify(html)};
    await page.route('http://example.test/**', (route) => route.fulfill({ body, contentType: 'text/html' }));
    await page.goto('http://example.test/');
  }`);
}
