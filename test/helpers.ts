import { readFile, writeFile } from 'node:fs/promises';
import { test as base, expect } from '@playwright/test';
import type { Page } from 'playwright-core';
import { type ClickOptions, Presenter } from '../src/index.ts';

export { expect };

const pagesDir = new URL('pages/', import.meta.url);
const ORIGIN = 'http://presenter.test';
/** Time for the caption to fade in after its overlay is shown (`fadeMs` is 450), with some margin. */
const CAPTION_FADE_IN_MS = 600;

/**
 * Serves `test/pages/*.html` at `http://presenter.test/<name>.html`, without network.
 * Each page starts with a comment listing what the tests rely on.
 */
export const test = base.extend<{ open: (name: string) => Promise<void> }>({
  page: async ({ page }, use) => {
    await page.route(`${ORIGIN}/**`, async (route) => {
      const name = new URL(route.request().url()).pathname.slice(1);
      const body = await readFile(new URL(name, pagesDir), 'utf8').catch(() => null);
      await (body === null
        ? route.fulfill({ status: 404 })
        : route.fulfill({ body, contentType: 'text/html; charset=utf-8' }));
    });
    await use(page);
  },
  open: async ({ page }, use) => {
    await use(async (name) => {
      await page.goto(`${ORIGIN}/${name}.html`);
    });
  },
});

/** Visual baselines are macOS-only for now: font rendering differs on the Linux CI machines. */
export const skipVisualOnCI = () => test.skip(!!process.env.CI, 'visual baselines are macOS-only for now');

/**
 * Overlays are drawn outside the page DOM, so tests can't wait for them with locators. The spy records each
 * overlay's HTML as it's shown, which tells a visual test when the caption is up and the frame is final.
 */
export function spyOverlays(page: Page): { shown: string[] } {
  const screencast = page.screencast;
  const original = screencast.showOverlay.bind(screencast);
  const shown: string[] = [];
  screencast.showOverlay = async (html, options) => {
    shown.push(html);
    return await original(html, options);
  };
  return { shown };
}

/**
 * Runs the presenter action and returns a screenshot taken while its caption is on screen. The caption shows only
 * after the drag selection has finished, so the frame is still at that point. The rest of the action is only the
 * caption's hold time, so the test doesn't wait for it.
 */
export async function screenshotWithCaption(
  page: Page,
  caption: string,
  action: (presenter: Presenter) => Promise<unknown>,
): Promise<Buffer> {
  const spy = spyOverlays(page);
  const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
  const running = action(presenter);
  // The action's remaining wait rejects when the page closes at the end of the test.
  running.catch(() => {});
  // Racing the action surfaces its own error when it fails before the caption shows.
  await Promise.race([expect.poll(() => spy.shown.some((html) => html.includes(caption))).toBe(true), running]);
  await page.waitForTimeout(CAPTION_FADE_IN_MS);
  const png = await page.screenshot();
  await presenter.dispose();
  return png;
}

/**
 * Runs the presenter action and returns a screenshot taken right before its `press`-th press (a ripple overlay), so
 * the pointer rests on what it's about to press, e.g. the answer button of a drawn dialog. The action waits until
 * the screenshot is taken.
 */
export async function screenshotBeforePress(
  page: Page,
  press: number,
  action: (presenter: Presenter) => Promise<unknown>,
): Promise<Buffer> {
  const screencast = page.screencast;
  const original = screencast.showOverlay.bind(screencast);
  let presses = 0;
  let png: Buffer | undefined;
  screencast.showOverlay = async (html, options) => {
    if (html.includes('pw-presenter-click-') && ++presses === press)
      png = await page.screenshot({ animations: 'disabled' });
    return await original(html, options);
  };
  const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
  await action(presenter);
  await presenter.dispose();
  if (!png) throw new Error(`the action made ${presses} presses, expected at least ${press}`);
  return png;
}

/** Creates files named `names` in the test's output dir, each holding its name, and returns their absolute paths. */
export async function files(...names: string[]): Promise<string[]> {
  return await Promise.all(
    names.map(async (name) => {
      const path = test.info().outputPath(name);
      await writeFile(path, name);
      return path;
    }),
  );
}

/** A presenter that draws nothing, for tests of what the helpers do on the page. */
export const disabledPresenter = (page: Page) => new Presenter(page.context(), { enabled: false });

/** Clicks the element with a disabled presenter, declaring the dialog; it's `unknown` to test invalid ones too. */
export const clickWith = (page: Page, selector: string, dialog: unknown) =>
  disabledPresenter(page).click(page.locator(selector), undefined, { dialog: dialog as ClickOptions['dialog'] });
