import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

test('highlight-in-modal: the selection shows over the backdrop, and the page behind does not scroll', async ({
  page,
  open,
}) => {
  await open('modal');
  const caption = 'Six lists to choose from';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#cards'), caption));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(png).toMatchSnapshot('highlight-in-modal.png');
});

test('modal-heading: picks the dialog heading, not the covered page heading', async ({ page, open }) => {
  await open('modal');
  const caption = 'The onboarding wizard';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlightPageHeading(caption));
  expect(png).toMatchSnapshot('modal-heading.png');
});
