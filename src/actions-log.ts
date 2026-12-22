/** Geometry and measured scrolling for presenter actions across the pages of a browser context. */

import type { Frame, JSHandle } from 'playwright-core';
import { fingertipOffset, highlightBottomDistance } from './cursor.js';
import { frameOf } from './frames.js';
import { type ScrollBounds, type Scroller, scrollBounds } from './scrolling.js';
import type { Box } from './types.js';

/** Visible rectangle in main-frame coordinates and the scroller's state before the action, in CSS pixels. */
type Container = Box & {
  id: number;
  kind: ScrollBounds['kind'];
  scrollLeft: number;
  scrollTop: number;
  scrollHeight: number;
  maxScrollTop: number;
  /** Content hidden at the top and left by clipping or a sticky header. */
  insetTop: number;
  insetLeft: number;
};

export type PresenterAction = {
  method: 'highlightPageHeading' | 'highlight' | 'click' | 'hover' | 'fill';
  caption?: string;
  container: Container;
  /** Target and cursor clearance in unscrolled container content coordinates, excluding the movable caption. */
  area: Box;
  /** Net movement during the action, in CSS pixels. */
  scrollX: number;
  scrollY: number;
  /** A scrolling drag must stay synchronized with its highlight. */
  scrollDuringHighlight: boolean;
};

type ActionTarget = {
  method: PresenterAction['method'];
  caption: string | undefined;
  box: Box | null;
  cursorSize: number;
};

type Registry = { timeOrigin: number; url: string; ids: JSHandle<WeakMap<Element | Document, number>> };

export class ActionsLog {
  #actions: PresenterAction[] = [];
  #registries = new Map<Frame, Registry>();
  #nextId = 0;

  snapshot(): PresenterAction[] {
    return this.#actions.map((action) => ({ ...action, container: { ...action.container }, area: { ...action.area } }));
  }

  async dispose(): Promise<void> {
    await Promise.all([...this.#registries.values()].map(({ ids }) => ids.dispose().catch(() => {})));
    this.#registries.clear();
  }

  /** Keep IDs local to the presenter without adding properties to the page or retaining detached elements. */
  async #containerId(scroller: Scroller, { timeOrigin, url }: Pick<Registry, 'timeOrigin' | 'url'>) {
    const frame = await frameOf(scroller);
    if (!frame) throw new Error('Missing scroller frame');
    let registry = this.#registries.get(frame);
    if (!registry || registry.timeOrigin !== timeOrigin || registry.url !== url) {
      await registry?.ids.dispose().catch(() => {});
      const ids = await scroller.evaluateHandle(() => new WeakMap<Element | Document, number>());
      registry = { timeOrigin, url, ids };
      this.#registries.set(frame, registry);
    }
    return scroller.evaluate(
      (el, { ids, next }) => {
        const key = el ?? document;
        const id = ids.get(key) ?? next;
        ids.set(key, id);
        return id;
      },
      { ids: registry.ids, next: this.#nextId++ },
    );
  }

  /** Records the target before scrolling and the net scroll of its scroller once the action finishes. */
  async measure(
    scroller: Scroller,
    { method, caption, box, cursorSize }: ActionTarget,
    action: (onDragScroll: () => void) => Promise<string>,
  ): Promise<string> {
    let scrollDuringHighlight = false;
    const run = () =>
      action(() => {
        scrollDuringHighlight = true;
      });
    if (!box) return run();
    const before = await scrollPosition(scroller, box).catch(() => undefined);
    if (!before) return run();
    const id = await this.#containerId(scroller, before);
    const container: Container = {
      id,
      kind: before.kind,
      x: before.left,
      y: before.top,
      width: Math.max(0, before.right - before.left),
      height: Math.max(0, before.bottom - before.top),
      insetTop: before.top - before.originY,
      insetLeft: before.left - before.originX,
      scrollTop: before.scrollY,
      scrollLeft: before.scrollX,
      scrollHeight: before.scrollHeight,
      maxScrollTop: before.maxScroll,
    };
    const highlighting = method === 'highlight' || method === 'highlightPageHeading';
    const tipX = box.x + box.width / (highlighting ? 1 : 2);
    const tipY = box.y + box.height / (highlighting ? 1 : 2);
    const offset = fingertipOffset(cursorSize);
    const left = Math.min(box.x, tipX - offset.x);
    const top = Math.min(box.y, tipY - offset.y);
    const clearance = highlighting ? highlightBottomDistance(cursorSize) : cursorSize - offset.y;
    const area = {
      x: left - before.originX + before.scrollX,
      y: top - before.originY + before.scrollY,
      width: Math.max(box.x + box.width, tipX - offset.x + cursorSize) - left,
      height: Math.max(box.y + box.height, tipY + clearance) - top,
    };
    const result = await run();
    const after = await scrollPosition(scroller).catch(() => undefined);
    const sameDocument = after?.timeOrigin === before.timeOrigin && after.url === before.url;
    this.#actions.push({
      method,
      ...(caption === undefined ? {} : { caption }),
      container,
      area,
      scrollX: sameDocument ? after.scrollX - before.scrollX : 0,
      scrollY: sameDocument ? after.scrollY - before.scrollY : 0,
      scrollDuringHighlight,
    });
    return result;
  }
}

/** Identify the document so navigation can't look like scrolling. */
async function scrollPosition(scroller: Scroller, target?: Box) {
  const [bounds, document] = await Promise.all([
    scrollBounds(scroller, target),
    scroller.evaluate(() => ({ timeOrigin: performance.timeOrigin, url: location.href })),
  ]);
  return { ...bounds, ...document };
}
