import { type HighlightOptions, Presenter } from '../../src/index.ts';
import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

test('requires a non-blank caption for both highlight methods', async ({ page }) => {
  const presenter = new Presenter(page.context(), { enabled: false });
  const target = page.locator('h1');
  // @ts-expect-error Simulates a JavaScript caller omitting the caption.
  await expect(presenter.highlight(target)).rejects.toThrow('highlight: a non-blank caption is required');
  // @ts-expect-error Simulates a JavaScript caller omitting the caption.
  await expect(presenter.highlightPageHeading()).rejects.toThrow(
    'highlightPageHeading: a non-blank caption is required',
  );
  await expect(presenter.highlight(target, '')).rejects.toThrow('highlight: a non-blank caption is required');
  await expect(presenter.highlightPageHeading(' \t')).rejects.toThrow(
    'highlightPageHeading: a non-blank caption is required',
  );
  await presenter.dispose();
});

test('ignores hidden duplicates without waiting for the timeout, and returns the number of elements', async ({
  page,
  open,
}) => {
  await open('duplicates');
  const timeout = 10_000;
  page.setDefaultTimeout(timeout);
  const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
  const start = Date.now();
  expect(await presenter.highlight(page.locator('.item'), 'Two visible items')).toBe('Highlighted 2 element(s).');
  expect(Date.now() - start).toBeLessThan(timeout);
  await presenter.dispose();
});

test('fails when no element is visible, and counts the hidden matches', async ({ page, open }) => {
  await open('duplicates');
  await page.locator('.desktop').evaluateAll((els) => {
    for (const el of els) el.remove();
  });
  page.setDefaultTimeout(500);
  const presenter = new Presenter(page.context(), { enabled: true });
  await expect(presenter.highlight(page.locator('.item'), 'Visible items')).rejects.toThrow(
    "highlight: no visible element matches locator('.item') (2 hidden matches)",
  );
  await presenter.dispose();
});

test('a tall highlight with a visible start scrolls only during the selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 694 });
  await page.setContent('<div style="margin-top: 240px; height: 1500px">Todos</div>');
  const list = page.locator('div');
  const initial = (await list.boundingBox())!;
  const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
  const show = page.screencast.showOverlay.bind(page.screencast);
  let topBeforeMove: number | undefined;
  page.screencast.showOverlay = async (html, options) => {
    if (html.includes('pw-presenter-move-')) topBeforeMove = (await list.boundingBox())?.y;
    return show(html, options);
  };

  await presenter.highlight(list, 'The full list', { area: 'box' });
  await presenter.dispose();
  expect(topBeforeMove).toBe(initial.y);
  const end = (await list.boundingBox())!;
  expect(end.y + end.height).toBeLessThanOrEqual(694);
});

test.describe('looks', () => {
  skipVisualOnCI();

  const scenarios: { name: string; page: string; target: string; caption: string; options?: HighlightOptions }[] = [
    { name: 'default', page: 'cards', target: '.card >> nth=1', caption: 'Due tomorrow' },
    {
      name: 'error-style',
      page: 'cards',
      target: '.card >> nth=1',
      caption: 'Wrong due date',
      options: { style: 'error' },
    },
    { name: 'several-elements', page: 'paragraph', target: '#short, #other', caption: 'Two paragraphs' },
    { name: 'text-only', page: 'paragraph', target: '#short', caption: 'Only the text' },
    { name: 'underlined', page: 'underlined', target: '#title', caption: 'A bottom border is not a box' },
    {
      name: 'text-of-box',
      page: 'cards',
      target: '.card >> nth=1',
      caption: 'Only the contents',
      options: { area: 'text' },
    },
    { name: 'box', page: 'paragraph', target: '#short', caption: 'The whole box', options: { area: 'box' } },
  ];

  for (const { name, page: pageName, target, caption, options } of scenarios) {
    test(name, async ({ page, open }) => {
      await open(pageName);
      const png = await screenshotWithCaption(page, caption, (p) =>
        p.highlight(page.locator(target), caption, options),
      );
      expect(png).toMatchSnapshot(`${name}.png`);
    });
  }
});
