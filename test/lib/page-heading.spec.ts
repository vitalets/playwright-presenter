import { Presenter } from '../../src/index.ts';
import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

test('main-heading', async ({ page, open }) => {
  await open('cards');
  const caption = 'Todos page';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlightPageHeading(caption));
  expect(png).toMatchSnapshot('main-heading.png');
});

test('no-heading: section headings and h3 and deeper are not the page heading', async ({ page, open }) => {
  await open('sections');
  const presenter = new Presenter(page.context(), { startPauseMs: 0, enabled: true });
  expect(await presenter.highlightPageHeading('Sections page')).toBe('No heading found.');
  await page.locator('h2').evaluateAll((elements) => {
    for (const el of elements) el.remove();
  });
  expect(await presenter.highlightPageHeading('Sections page')).toBe('No heading found.');
  await presenter.dispose();
});
