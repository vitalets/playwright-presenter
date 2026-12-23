import type { Page } from 'playwright-core';
import { Presenter } from '../../src/index.ts';
import { test as base, expect, screenshotWithCaption, skipVisualOnCI } from '../helpers.ts';

const picker = (page: Page) => page.locator('iframe').contentFrame();
const scrollYOf = async (page: Page) =>
  [
    await page.evaluate(() => scrollY),
    await picker(page)
      .locator(':root')
      .evaluate(() => scrollY),
  ] as const;

const test = base.extend<{ presenter: Presenter }>({
  presenter: async ({ page }, use) => {
    const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
    await use(presenter);
    await presenter.dispose();
  },
});

test.describe('in an offset iframe', () => {
  test.beforeEach(async ({ open }) => {
    await open('iframe-modal');
  });

  test('clicks a button at its bottom right corner, without scrolling', async ({ page, presenter }) => {
    await presenter.click(picker(page).getByRole('button', { name: 'Select' }));
    await expect(picker(page).locator('body')).toHaveAttribute('data-clicked', 'Select');
    expect(await scrollYOf(page)).toEqual([0, 0]);
  });

  test('hovers a button at its bottom right corner, without scrolling', async ({ page, presenter }) => {
    await presenter.hover(picker(page).getByRole('button', { name: 'Select' }));
    await expect(picker(page).locator('body')).toHaveAttribute('data-hovered', 'Select');
    expect(await scrollYOf(page)).toEqual([0, 0]);
  });

  test('fills an input at its bottom edge, without scrolling', async ({ page, presenter }) => {
    await presenter.fill(picker(page).getByLabel('File name'), 'a.txt');
    await expect(picker(page).getByLabel('File name')).toHaveValue('a.txt');
    expect(await scrollYOf(page)).toEqual([0, 0]);
  });

  test('highlights text at its bottom edge in page coordinates, without scrolling', async ({ page, presenter }) => {
    const status = picker(page).getByText('3 files selected');
    const box = await status.boundingBox();
    const { actions } = await presenter.scenario(async () => {
      expect(await presenter.highlight(status, 'Three files ready')).toBe('Highlighted 1 element(s).');
    });
    expect(await scrollYOf(page)).toEqual([0, 0]);
    // The selection extends 8px past the text. Only 14 of the hand's 24 SVG units lie right of the fingertip.
    const { container, area } = actions[0]!;
    expect(container.x + area.x + area.width).toBeCloseTo((box?.x ?? 0) + (box?.width ?? 0) + 8 + (40 * 14) / 24, 0);
  });

  test('scrolls the iframe, not the page, to a button below its fold, and logs it in page coordinates', async ({
    page,
    presenter,
  }) => {
    const button = picker(page).getByRole('button', { name: 'Load more' });
    const before = await button.boundingBox();
    const { actions } = await presenter.scenario(async () => {
      await presenter.click(button);
    });
    await expect(picker(page).locator('body')).toHaveAttribute('data-clicked', 'Load more');
    const [pageScroll, frameScroll] = await scrollYOf(page);
    expect(pageScroll).toBe(0);
    expect(frameScroll).toBeGreaterThan(0);
    const frameBox = await page.locator('iframe').boundingBox();
    const after = await button.boundingBox();
    expect(after?.y).toBeGreaterThanOrEqual(frameBox?.y ?? Number.NaN);
    expect((after?.y ?? 0) + (after?.height ?? 0)).toBeLessThanOrEqual((frameBox?.y ?? 0) + (frameBox?.height ?? 0));
    const [action] = actions;
    expect(action?.scrollY).toBe(frameScroll);
    expect(action?.container).toMatchObject({ kind: 'frame', x: 64, y: 36, width: 1152, height: 648, scrollTop: 0 });
    expect(action?.area.y).toBeCloseTo((before?.y ?? 0) - 36);
  });
});

test('scrolls the page to a button in an iframe that ends below the fold', async ({ page, open, presenter }) => {
  await open('iframe-inline');
  const button = picker(page).getByRole('button', { name: 'Send' });
  await presenter.click(button);
  await expect(picker(page).locator('body')).toHaveAttribute('data-clicked', 'Send');
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const box = await button.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(720);
});

test.describe('looks', () => {
  skipVisualOnCI();

  test('iframe-highlight: the selection and caption cover the text at the iframe bottom edge', async ({
    page,
    open,
  }) => {
    await open('iframe-modal');
    const caption = 'Three files';
    const png = await screenshotWithCaption(page, caption, (p) =>
      p.highlight(picker(page).getByText('3 files selected'), caption),
    );
    expect(png).toMatchSnapshot('iframe-highlight.png');
  });
});
