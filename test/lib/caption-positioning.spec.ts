import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

/**
 * Each scenario puts #target somewhere on a 1280×720 screen that doesn't scroll. The caption prefers the inside of
 * the selection, including its 8 px padding, when it has enough clearance. Otherwise it tries above, right, below,
 * left, and the bottom of the viewport.
 */
const scenarios: {
  name: string;
  target: { left: number; top: number; width: number; height: number };
  caption: string;
  header?: boolean;
}[] = [
  { name: 'above', target: { left: 100, top: 300, width: 900, height: 67 }, caption: 'Caption above' },
  { name: 'inside', target: { left: 100, top: 100, width: 900, height: 68 }, caption: 'Caption inside' },
  {
    name: 'inside-with-vertical-clearance',
    target: { left: 100, top: 100, width: 230, height: 128 },
    caption: 'Caption inside',
  },
  { name: 'right', target: { left: 500, top: 20, width: 200, height: 40 }, caption: 'Caption right' },
  { name: 'below', target: { left: 1010, top: 20, width: 254, height: 40 }, caption: 'Caption below' },
  { name: 'left', target: { left: 1010, top: 20, width: 254, height: 672 }, caption: 'This caption goes on the left' },
  {
    name: 'bottom',
    target: { left: 360, top: 8, width: 560, height: 704 },
    caption: 'A caption too wide to fit anywhere around this large selection',
  },
  {
    name: 'not-under-sticky-header',
    target: { left: 100, top: 128, width: 200, height: 40 },
    caption: 'No room above, below the header',
    header: true,
  },
];

for (const { name, target, caption, header } of scenarios) {
  test(name, async ({ page, open }) => {
    await open('positions');
    await page.locator('#target').evaluate((el, box) => {
      for (const [key, px] of Object.entries(box)) el.style.setProperty(key, `${px}px`);
    }, target);
    if (header) await page.locator('header').evaluate((el) => el.removeAttribute('hidden'));
    const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#target'), caption));
    expect(png).toMatchSnapshot(`${name}.png`);
  });
}
