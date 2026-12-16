import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

for (const { name, width, height, snapshot } of [
  { name: 'mobile', width: 390, height: 844, snapshot: 'below-the-fold-mobile.png' },
  { name: 'tablet', width: 768, height: 1024, snapshot: 'below-the-fold-tablet.png' },
  { name: 'desktop', width: 1280, height: 720, snapshot: 'below-the-fold.png' },
]) {
  test(`below-the-fold (${name}): scrolls just until the element shows, with a gap at the bottom`, async ({
    page,
    open,
  }) => {
    await page.setViewportSize({ width, height });
    await open('long');
    const caption = 'Groceries';
    const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#below'), caption));
    expect(png).toMatchSnapshot(snapshot);
  });
}

test('scrolled-back-up: scrolls back to an element above, with room for the caption', async ({ page, open }) => {
  await open('long');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const caption = 'Groceries';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#below'), caption));
  expect(png).toMatchSnapshot('scrolled-back-up.png');
});

test('tall-area: an area taller than the screen is scrolled along to its end', async ({ page, open }) => {
  await open('long');
  const caption = 'All 20 todos';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#rows'), caption));
  expect(png).toMatchSnapshot('tall-area.png');
});

test('below-sticky-header: the selection and caption stay below the header', async ({ page, open }) => {
  await open('sticky');
  const caption = 'Todos per page: 3';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#target'), caption));
  expect(png).toMatchSnapshot('below-sticky-header.png');
});

test('in-sticky-header: highlights an element of the stuck header without scrolling', async ({ page, open }) => {
  await open('sticky');
  await page.evaluate(() => scrollTo(0, 800));
  const caption = 'Settings';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('header h1'), caption));
  expect(png).toMatchSnapshot('in-sticky-header.png');
});

test('inner-scroller: scrolls the feed that holds the element, keeping it above the toolbar', async ({
  page,
  open,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open('inner-scroll');
  const caption = 'Groceries';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#below'), caption));
  expect(png).toMatchSnapshot('inner-scroller.png');
});
