import { expect, screenshotWithCaption, skipVisualOnCI, test } from './helpers.ts';

skipVisualOnCI();

test('below-the-fold: scrolls just until the element shows, with a gap at the bottom', async ({ page, open }) => {
  await open('long');
  const caption = 'Version 2.0';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#below'), caption));
  expect(png).toMatchSnapshot('below-the-fold.png');
});

test('scrolled-back-up: scrolls back to an element above, with room for the caption', async ({ page, open }) => {
  await open('long');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const caption = 'Version 2.0';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#below'), caption));
  expect(png).toMatchSnapshot('scrolled-back-up.png');
});

test('tall-area: an area taller than the screen is scrolled along to its end', async ({ page, open }) => {
  await open('long');
  const caption = 'All 20 changes';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#rows'), caption));
  expect(png).toMatchSnapshot('tall-area.png');
});

test('below-sticky-header: the selection and caption stay below the header', async ({ page, open }) => {
  await open('sticky');
  const caption = 'Items per page: 3';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#target'), caption));
  expect(png).toMatchSnapshot('below-sticky-header.png');
});
