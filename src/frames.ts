/** Where a frame's content shows on screen, to bring what's measured inside an iframe into main-frame coordinates. */

import type { Frame, JSHandle, Locator } from 'playwright-core';

/**
 * Where a child frame's viewport is, in main-frame viewport coordinates (the ones of `locator.boundingBox()`): its
 * origin, and the rows of it that show, clipped by the iframe elements around it and the screen.
 */
export type FrameView = {
  x: number;
  y: number;
  left: number;
  right: number;
  /** Top edge of the part that shows. */
  top: number;
  /** Bottom edge of the part that shows; above `top` when none of it does. */
  bottom: number;
};

/** The frame of the document that the locator's first match or the handle belongs to. */
export async function frameOf(target: Locator | JSHandle): Promise<Frame | null> {
  const root = await ('first' in target
    ? target.first().evaluateHandle(() => document.documentElement)
    : target.evaluateHandle(() => document.documentElement));
  try {
    return (await root.asElement()?.ownerFrame()) ?? null;
  } finally {
    await root.dispose();
  }
}

/** Where the frame's viewport is on screen, see `FrameView`. `undefined` for the main frame. */
export async function frameViewOf(frame: Frame | null): Promise<FrameView | undefined> {
  const parent = frame?.parentFrame();
  if (!frame || !parent) return undefined;
  const element = await frame.frameElement();
  try {
    // The content box of the iframe element, in its parent frame's viewport coordinates.
    const content = await element.evaluate((node) => {
      const el = node as Element;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const paddingTop = parseFloat(style.paddingTop);
      return {
        x: rect.left + el.clientLeft + parseFloat(style.paddingLeft),
        y: rect.top + el.clientTop + paddingTop,
        width: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        screenWidth: innerWidth,
        height: el.clientHeight - paddingTop - parseFloat(style.paddingBottom),
        screenHeight: innerHeight,
      };
    });
    const outer = await frameViewOf(parent);
    const x = content.x + (outer?.x ?? 0);
    const y = content.y + (outer?.y ?? 0);
    return {
      x,
      y,
      left: Math.max(x, outer?.left ?? 0),
      right: Math.min(x + content.width, outer?.right ?? content.screenWidth),
      top: Math.max(y, outer?.top ?? 0),
      bottom: Math.min(y + content.height, outer?.bottom ?? content.screenHeight),
    };
  } finally {
    await element.dispose();
  }
}
