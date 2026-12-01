import { expect, screenshotWithCaption, skipVisualOnCI, test } from './helpers.ts';

skipVisualOnCI();

test('main-heading', async ({ page, open }) => {
  await open('cards');
  const caption = 'Invoice overview';
  const png = await screenshotWithCaption(page, caption, (p) => p.highlightPageHeading(caption));
  expect(png).toMatchSnapshot('main-heading.png');
});
