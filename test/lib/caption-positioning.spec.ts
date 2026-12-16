import { expect, screenshotWithCaption, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

/**
 * Each scenario positions #target on a page that doesn't scroll. The visible selection includes its 8 px padding.
 */
const scenarios: {
  name: string;
  target: { left: number; top: number; width: number; height: number };
  caption: string;
  header?: boolean;
  viewport?: { width: number; height: number };
}[] = [
  { name: 'above', target: { left: 100, top: 300, width: 900, height: 67 }, caption: 'Caption above' },
  { name: 'inside', target: { left: 100, top: 100, width: 900, height: 360 }, caption: 'Caption inside' },
  {
    name: 'above-wide-shallow-selection',
    target: { left: 100, top: 300, width: 900, height: 160 },
    caption: 'Caption above a wide selection',
  },
  {
    name: 'inside-when-outside-is-blocked',
    target: { left: 350, top: 8, width: 400, height: 704 },
    caption: 'Inside when all outside spots fail',
    viewport: { width: 1100, height: 720 },
  },
  {
    name: 'above-when-caption-covers-too-much',
    target: { left: 100, top: 100, width: 380, height: 200 },
    caption: 'WWWWWWWWWWWWWWW',
    viewport: { width: 640, height: 400 },
  },
  {
    name: 'above-when-caption-lacks-edge-clearance',
    target: { left: 100, top: 80, width: 320, height: 300 },
    caption: 'WWWWWWWWWWWWWWW',
    viewport: { width: 640, height: 400 },
  },
  {
    name: 'above-narrow-selection',
    target: { left: 100, top: 100, width: 230, height: 128 },
    caption: 'Caption above',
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
    name: 'wraps-when-too-wide-for-the-screen',
    target: { left: 16, top: 300, width: 358, height: 60 },
    caption: 'A caption too long for one line on a phone',
    viewport: { width: 390, height: 844 },
  },
  {
    name: 'not-under-sticky-header',
    target: { left: 100, top: 128, width: 200, height: 40 },
    caption: 'No room above, below the header',
    header: true,
  },
];

for (const { name, target, caption, header, viewport } of scenarios) {
  test(name, async ({ page, open }) => {
    if (viewport) await page.setViewportSize(viewport);
    await open('positions');
    await page.locator('#target').evaluate((el, box) => {
      for (const [key, px] of Object.entries(box)) el.style.setProperty(key, `${px}px`);
    }, target);
    if (header) await page.locator('header').evaluate((el) => el.removeAttribute('hidden'));
    const png = await screenshotWithCaption(page, caption, (p) => p.highlight(page.locator('#target'), caption));
    expect(png).toMatchSnapshot(`${name}.png`);
  });
}
