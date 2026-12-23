/** playwright-presenter 1644aab (MIT). */
async (page) => {
if (typeof page.screencast?.showOverlay !== 'function') {
  throw new Error('playwright-presenter requires page.screencast.showOverlay (Playwright 1.59 or newer). ' +
    'Update the Playwright runtime used by your CLI or MCP server.');
}
"use strict";
var __presenter = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    Presenter: () => Presenter
  });

  // src/utils.ts
  var plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("h") ? "es" : "s"}`;
  function escapeHtml(text) {
    return text.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] ?? c);
  }
  function getErrorMessage(error) {
    const message = error?.message;
    return typeof message === "string" ? message : String(error);
  }
  var isAbsolutePath = (path) => /^(\/|[a-zA-Z]:[\\/]|\\\\)/.test(path);
  var baseName = (path) => path.split(/[\\/]/).pop() ?? path;
  function truncateMiddle(text, max) {
    const chars = [...text];
    if (chars.length <= max) return text;
    const head = Math.ceil((max - 1) / 2);
    return `${chars.slice(0, head).join("")}…${chars.slice(chars.length - (max - 1 - head)).join("")}`;
  }
  async function disposeOverlay(overlay) {
    if (overlay) await overlay.dispose().catch(() => {
    });
  }

  // src/caption.ts
  var CAPTION_ROOM = 72;
  var CAPTION_HEIGHT = 44;
  var CAPTION_HORIZONTAL_PADDING = 32;
  var MIN_INSIDE_CLEARANCE = 20;
  var LARGE_INSIDE_CLEARANCE = 50;
  var INSIDE_FIRST_VIEWPORT_SHARE = 0.5;
  var MAX_INSIDE_AREA_SHARE = 0.15;
  var ABOVE_CENTER_WIDTH_RATIO = 2;
  function holdTime(caption) {
    return caption ? Math.min(6500, Math.max(2800, 1500 + 70 * caption.length)) : 1800;
  }
  function captionRoom(size) {
    return size ? size.height + CAPTION_ROOM - CAPTION_HEIGHT : 0;
  }
  function captionMaxWidth(viewportWidth) {
    return Math.min(640, viewportWidth - 32);
  }
  function captionPlacement(size, boxes, { width, height }, inset, preferInside = false) {
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    const left = Math.min(...boxes.map((b) => b.x));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const maxWidth = captionMaxWidth(width);
    const w = Math.min(maxWidth, size.width);
    const h = size.height;
    const gap = 12;
    const clampX = (x, captionWidth = w) => Math.max(16, Math.min(x, width - captionWidth - 16));
    const clampY = (y) => Math.max(inset + 8, Math.min(y, height - h - 8));
    const fitsX = (x) => x >= 16 && x + w <= width - 16;
    const pointerInside = {
      x: (left + right - w) / 2,
      y: (top + bottom - h) / 2,
      fits: !preferInside && bottom - top >= 4 * h && right - left >= w + 96,
      where: "inside"
    };
    const visibleLeft = Math.max(left, 0);
    const visibleRight = Math.min(right, width);
    const visibleTop = Math.max(top, inset);
    const visibleBottom = Math.min(bottom, height);
    const visibleWidth = visibleRight - visibleLeft;
    const visibleHeight = visibleBottom - visibleTop;
    const horizontalClearance = (visibleWidth - w) / 2;
    const verticalClearance = (visibleHeight - h) / 2;
    const highlightInside = {
      x: visibleLeft + horizontalClearance,
      y: visibleTop + verticalClearance,
      fits: preferInside && Math.min(horizontalClearance, verticalClearance) >= MIN_INSIDE_CLEARANCE && Math.max(horizontalClearance, verticalClearance) >= LARGE_INSIDE_CLEARANCE && w * h < visibleWidth * visibleHeight * MAX_INSIDE_AREA_SHARE,
      where: "inside"
    };
    const aboveLeft = preferInside && visibleWidth >= w * ABOVE_CENTER_WIDTH_RATIO ? visibleLeft + horizontalClearance : left;
    const above = {
      x: clampX(aboveLeft, w),
      y: top - gap - h,
      fits: top - gap - h >= inset + 8,
      where: "above"
    };
    const leftX = left - gap - w;
    const others = [
      { x: right + gap, y: clampY(top), fits: fitsX(right + gap), where: "right" },
      { x: clampX(left), y: bottom + gap, fits: bottom + gap + h <= height - 8, where: "below" },
      { x: leftX, y: clampY(top), fits: leftX >= 16 && left - gap <= width - 16, where: "left" }
    ];
    const fallback = { x: (width - w) / 2, y: height - h - 24, fits: true, where: "bottom" };
    const insideFirst = visibleWidth >= width * INSIDE_FIRST_VIEWPORT_SHARE && visibleHeight >= (height - inset) * INSIDE_FIRST_VIEWPORT_SHARE;
    const candidates = insideFirst ? [highlightInside, above, pointerInside, ...others] : [above, pointerInside, ...others, highlightInside];
    const spot = candidates.find((candidate) => candidate.fits) ?? fallback;
    return {
      x: spot.x,
      y: spot.y,
      width: w,
      height: h,
      maxWidth,
      center: { x: spot.x + w / 2, y: spot.y + h / 2 },
      where: spot.where
    };
  }
  function fadedHtml(id, html, ms, fadeMs) {
    const fade = Math.min(50, fadeMs / ms * 100).toFixed(2);
    const fadeEnd = (100 - Number(fade)).toFixed(2);
    return `<style>@keyframes ${id} { 0% { opacity: 0; } ${fade}% { opacity: 1; } ${fadeEnd}% { opacity: 1; } 100% { opacity: 0; } }@keyframes ${id}-rise { from { translate: 0 8px; } to { translate: 0 0; } }.${id}-rise { animation: ${id}-rise ${fadeMs}ms ease-out both; }</style><div style="animation: ${id} ${ms}ms linear both">${html}</div>`;
  }
  function captionStyle(font) {
    return `box-sizing:border-box; padding:8px ${CAPTION_HORIZONTAL_PADDING / 2}px; font:600 20px/28px ${font}; white-space:normal; overflow-wrap:anywhere; text-wrap:balance;`;
  }
  function captionHtml(caption, spot, palette, font, riseClass) {
    const style = `position:absolute; ${captionStyle(font)} border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.3); width:${spot.width}px; max-width:${spot.maxWidth}px; background:${palette.caption}; color:#111827;`;
    return `<div class="${riseClass}" style="${style} left:${spot.x}px; top:${spot.y}px">${escapeHtml(caption)}</div>`;
  }
  async function captionFont(presenterPage) {
    const site = await presenterPage.page.evaluate(() => getComputedStyle(document.body).fontFamily).then((font) => font ? `${font.replace(/"/g, "'")}, ` : "").catch(() => "");
    return site + presenterPage.options.font;
  }
  async function measureCaption(presenterPage, caption) {
    const font = await captionFont(presenterPage);
    const { width } = await presenterPage.viewport();
    const size = await presenterPage.page.evaluate(
      ({ caption: caption2, style, maxWidth }) => {
        const host = document.createElement("div");
        host.style.cssText = `all:initial; position:fixed; left:0; top:0; width:${innerWidth}px; visibility:hidden;`;
        const pill = document.createElement("div");
        pill.style.cssText = `${style} position:absolute; left:0; top:0; max-width:${maxWidth}px;`;
        pill.textContent = caption2;
        host.attachShadow({ mode: "open" }).append(pill);
        document.documentElement.append(host);
        try {
          const range = document.createRange();
          range.selectNodeContents(pill);
          const lines = [...range.getClientRects()];
          const { paddingLeft, paddingRight } = getComputedStyle(pill);
          const textWidth = Math.max(...lines.map((r) => r.right)) - Math.min(...lines.map((r) => r.left));
          const width2 = Math.ceil(textWidth + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 1;
          return { width: Math.min(width2, maxWidth), height: pill.getBoundingClientRect().height };
        } finally {
          host.remove();
        }
      },
      { caption, style: captionStyle(font), maxWidth: captionMaxWidth(width) }
    );
    return { font, size };
  }
  async function showCaption(presenterPage, caption, boxes, colors, ms, preferInside = false, measured) {
    const { font, size } = measured ?? await measureCaption(presenterPage, caption);
    const spot = captionPlacement(
      size,
      boxes,
      await presenterPage.viewport(),
      await presenterPage.topInset(),
      preferInside
    );
    const id = presenterPage.nextId("fade");
    const html = captionHtml(caption, spot, colors, font, `${id}-rise`);
    const fadeMs = presenterPage.ms(presenterPage.options.fadeMs);
    const overlay = await presenterPage.show(fadedHtml(id, html, presenterPage.ms(ms), fadeMs));
    presenterPage.removeAfter(overlay, ms);
  }

  // src/frames.ts
  async function frameOf(target) {
    const root = await ("first" in target ? target.first().evaluateHandle(() => document.documentElement) : target.evaluateHandle(() => document.documentElement));
    try {
      return await root.asElement()?.ownerFrame() ?? null;
    } finally {
      await root.dispose();
    }
  }
  async function frameViewOf(frame) {
    const parent = frame?.parentFrame();
    if (!frame || !parent) return void 0;
    const element = await frame.frameElement();
    try {
      const content = await element.evaluate((node) => {
        const el = node;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const paddingTop = parseFloat(style.paddingTop);
        return {
          x: rect.left + el.clientLeft + parseFloat(style.paddingLeft),
          y: rect.top + el.clientTop + paddingTop,
          width: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          screenWidth: innerWidth,
          height: el.clientHeight - paddingTop - parseFloat(style.paddingBottom),
          screenHeight: innerHeight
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
        bottom: Math.min(y + content.height, outer?.bottom ?? content.screenHeight)
      };
    } finally {
      await element.dispose();
    }
  }

  // src/scrolling.ts
  var SCROLL_MARGIN = 16;
  var POINTER_MARGIN = 48;
  async function scrollerOf(target) {
    const handle = "first" in target ? await target.first().elementHandle() : target;
    try {
      return await handle.evaluateHandle((node) => {
        const el = node;
        for (let a = el; a; a = a.parentElement) {
          const style = getComputedStyle(a);
          const root = a === document.documentElement || a === document.body;
          if (a !== el && !root && /^(auto|scroll|overlay)$/.test(style.overflowY) && a.scrollHeight > a.clientHeight)
            return a;
          if (style.position === "fixed") return null;
        }
        return document.scrollingElement ?? document.documentElement;
      });
    } finally {
      if (handle !== target) await handle.dispose();
    }
  }
  async function scrollBounds(scroller, target) {
    const view = await frameViewOf(await frameOf(scroller));
    const inFrame = view && target ? { ...target, x: target.x - view.x, y: target.y - view.y } : target;
    const bounds = await scrollBoundsInFrame(scroller, inFrame);
    if (!view) return bounds;
    const top = Math.max(bounds.top + view.y, view.top);
    const bottom = Math.min(bounds.bottom + view.y, view.bottom);
    return {
      ...bounds,
      top,
      bottom,
      left: Math.max(bounds.left + view.x, view.left),
      right: Math.min(bounds.right + view.x, view.right),
      originX: bounds.originX + view.x,
      originY: bounds.originY + view.y,
      kind: bounds.kind === "viewport" ? "frame" : bounds.kind
    };
  }
  async function scrollBoundsInFrame(scroller, target) {
    return await scroller.evaluate((el, target2) => {
      let top = 0;
      let bottom = innerHeight;
      let originX = 0;
      let originY = 0;
      let right = innerWidth;
      let x = innerWidth / 2;
      if (el && el !== document.scrollingElement) {
        const rect = el.getBoundingClientRect();
        originX = rect.left + el.clientLeft;
        originY = rect.top + el.clientTop;
        right = Math.min(innerWidth, originX + el.clientWidth);
        top = Math.max(0, originY);
        bottom = Math.min(innerHeight, rect.top + el.clientTop + el.clientHeight);
        x = rect.left + rect.width / 2;
      }
      let inset = top;
      for (const covering of document.elementsFromPoint(x, top + 1)) {
        const { position: position2 } = getComputedStyle(covering);
        if (position2 !== "fixed" && position2 !== "sticky") continue;
        const rect = covering.getBoundingClientRect();
        if (rect.height >= (bottom - top) / 2) break;
        const cx = target2 ? target2.x + target2.width / 2 : Number.NaN;
        const cy = target2 ? target2.y + target2.height / 2 : Number.NaN;
        const contains = cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom;
        if (!contains) inset = Math.max(inset, rect.bottom);
      }
      return {
        top: inset,
        bottom,
        left: Math.max(0, originX),
        right,
        originX,
        originY,
        kind: !el ? "fixed" : el === document.scrollingElement ? "viewport" : "element",
        scrollHeight: el?.scrollHeight ?? innerHeight,
        scrollX: el?.scrollLeft ?? 0,
        scrollY: el?.scrollTop ?? 0,
        maxScroll: el ? el.scrollHeight - el.clientHeight : 0
      };
    }, target);
  }
  function scrollDeltaForArea(area, { top, bottom }, captionRoom2, bottomDistance) {
    const lowestTip = bottom - bottomDistance;
    if (area.y >= top && area.y + area.height <= lowestTip) return 0;
    if (area.height > lowestTip - top - captionRoom2) {
      if (area.y >= top && area.y <= lowestTip) return 0;
      return area.y - top - SCROLL_MARGIN;
    }
    if (area.y + area.height > lowestTip) return area.y + area.height - lowestTip;
    return area.y - top - captionRoom2;
  }
  function scrollDeltaForBox(box, { top, bottom }, captionRoom2) {
    if (box.y >= top && box.y + box.height <= bottom) return 0;
    if (box.height > bottom - top - captionRoom2 - POINTER_MARGIN) return box.y + box.height / 2 - (top + bottom) / 2;
    if (box.y + box.height > bottom) return box.y + box.height - bottom + POINTER_MARGIN;
    return box.y - top - captionRoom2;
  }
  function assertInView(box, { top, bottom }, what, reach = 0, slack = 1) {
    const fits = box.height <= bottom - top;
    const startsInView = box.y >= top - slack && box.y < bottom;
    const endsInView = !fits || box.y + box.height - reach <= bottom + slack;
    if (startsInView && endsInView) return;
    throw new Error(
      `${what} can't be scrolled into view: it spans ${Math.round(box.y)}-${Math.round(box.y + box.height)}px, the visible area ${Math.round(top)}-${Math.round(bottom)}px`
    );
  }
  async function scrollAlong(scroller, ms, positions) {
    await scroller.evaluate(
      (el, { ms: ms2, positions: positions2 }) => new Promise((resolve, reject) => {
        const start = performance.now();
        const last = positions2.length - 1;
        const frame = (now) => {
          const t = Math.max(0, Math.min(1, (now - start) / ms2));
          const index = Math.min(Math.floor(t * last), last - 1);
          const from = positions2[index];
          const to = positions2[index + 1];
          if (from === void 0 || to === void 0) return reject(new Error("Missing highlight scroll position"));
          el?.scrollTo({ top: from + (to - from) * (t * last - index), behavior: "instant" });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
      { ms, positions }
    );
  }
  var SCROLL_MS = 700;
  var AFTER_SCROLL_MS = 200;
  async function smoothScrollBy(presenterPage, scroller, delta) {
    const before = (await scrollBounds(scroller)).scrollY;
    await scroller.evaluate(
      (el, { delta: delta2, ms }) => new Promise((resolve) => {
        if (!el) return resolve();
        const from = el.scrollTop;
        const to = Math.min(Math.max(0, from + delta2), el.scrollHeight - el.clientHeight);
        const start = performance.now();
        const frame = (now) => {
          const t = ms > 0 ? Math.max(0, Math.min(1, (now - start) / ms)) : 1;
          const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
          el.scrollTo({ top: from + (to - from) * eased, behavior: "instant" });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
      { delta, ms: presenterPage.ms(SCROLL_MS) }
    );
    await presenterPage.wait(AFTER_SCROLL_MS);
    return (await scrollBounds(scroller)).scrollY - before;
  }
  async function scrollTo(presenterPage, locator, method, captionRoom2 = CAPTION_ROOM) {
    const scroller = await scrollerOf(locator);
    try {
      const found = await locator.boundingBox();
      if (!found) throw new Error(`${method}: ${locator.toString()} has no bounding box`);
      const deltaFor = (b, bounds2) => scrollDeltaForBox(b, bounds2, captionRoom2);
      const box = await scrollToFrame(presenterPage, await frameOf(scroller), found, deltaFor);
      const bounds = await scrollBounds(scroller, box);
      const delta = scrollDeltaForBox(box, bounds, captionRoom2);
      if (delta && bounds.maxScroll > 0) await smoothScrollBy(presenterPage, scroller, delta);
      const moved = await locator.boundingBox();
      if (moved) assertInView(moved, await scrollBounds(scroller, moved), `${method}: ${locator.toString()}`);
    } finally {
      await scroller.dispose().catch(() => {
      });
    }
  }
  async function scrollToArea(presenterPage, scroller, area, captionRoom2, bottomDistance) {
    const deltaFor = (a, bounds2) => scrollDeltaForArea(a, bounds2, captionRoom2, bottomDistance);
    const shown = await scrollToFrame(presenterPage, await frameOf(scroller), area, deltaFor);
    const bounds = await scrollBounds(scroller, shown);
    const delta = deltaFor(shown, bounds);
    if (!delta || bounds.maxScroll <= 0) return shown;
    const scrolled = await smoothScrollBy(presenterPage, scroller, delta);
    return { ...shown, y: shown.y - scrolled };
  }
  async function scrollToFrame(presenterPage, frame, box, deltaFor) {
    const parent = frame?.parentFrame();
    if (!frame || !parent) return box;
    const element = await frame.frameElement();
    try {
      const before = await element.boundingBox();
      if (!before) return box;
      const clamped = { ...box, y: Math.max(before.y, Math.min(box.y, before.y + before.height - box.height)) };
      const inParent = await scrollToFrame(presenterPage, parent, clamped, deltaFor);
      const scroller = await scrollerOf(element);
      try {
        const bounds = await scrollBounds(scroller, inParent);
        const delta = deltaFor(inParent, bounds);
        if (delta && bounds.maxScroll > 0) await smoothScrollBy(presenterPage, scroller, delta);
      } finally {
        await scroller.dispose().catch(() => {
        });
      }
      const after = await element.boundingBox();
      return after ? { ...box, x: box.x + after.x - before.x, y: box.y + after.y - before.y } : box;
    } finally {
      await element.dispose();
    }
  }

  // src/cursor.ts
  var FINGERTIP = [10, 2.5];
  function fingertipOffset(size) {
    return { x: FINGERTIP[0] * size / 24, y: FINGERTIP[1] * size / 24 };
  }
  var MIN_SPACE_BELOW_CURSOR = 12;
  function highlightBottomDistance(cursorSize) {
    return Math.ceil(cursorSize - fingertipOffset(cursorSize).y + MIN_SPACE_BELOW_CURSOR);
  }
  var PRESS_DOWN_MS = 200;
  var CLICK_DELAY_MS = 100;
  var PRESS_MS = 450;
  var RIPPLE_MS = 800;
  function handSvg(size) {
    return `<svg style="position:static; width:${size}px; height:${size}px; overflow:visible" viewBox="0 0 24 24" fill="white" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4a1.5 1.5 0 0 1 3 0v6.3a1.5 1.5 0 0 1 3 .2a1.5 1.5 0 0 1 3 .3a1.5 1.5 0 0 1 3 .5V16c0 3.5-2.5 6-6 6h-2.2c-1.9 0-3.2-.7-4.4-1.9L3.9 16.1a1.4 1.4 0 0 1 2-2L8.5 16.5Z"/><path d="M11.5 10.3V13M14.5 10.5V13M17.5 10.8V13"/></svg>`;
  }
  function cursorHtml(x, y, size, animation = "") {
    const { x: hx, y: hy } = fingertipOffset(size);
    return `<div style="position:absolute; left:${x - hx}px; top:${y - hy}px; transform-origin:${hx}px ${hy}px; ${animation}">${handSvg(size)}</div>`;
  }
  function clickHtml(id, x, y, size, color, ms, elapsedMs = 0) {
    const down = (PRESS_DOWN_MS / PRESS_MS * 100).toFixed(1);
    return `<style>@keyframes ${id}-press { ${down}% { transform: scale(.9); } }</style>` + cursorHtml(x, y, size, `animation: ${id}-press ${ms(PRESS_MS)}ms ease-in-out ${-elapsedMs}ms;`) + rippleHtml(`${id}-ripple`, x, y, color, ms(RIPPLE_MS), ms(PRESS_DOWN_MS) - elapsedMs);
  }
  function rippleHtml(id, x, y, color, durationMs, delayMs) {
    return `<style>@keyframes ${id} { from { transform: scale(.2); opacity: .9; } to { transform: scale(1); opacity: 0; } }</style><div style="position:absolute; left:${x - 28}px; top:${y - 28}px; width:56px; height:56px; border-radius:50%; background:${color}; opacity:0; animation:${id} ${durationMs}ms ease-out ${delayMs}ms forwards"></div>`;
  }
  function moveHtml(id, from, to, size, ms) {
    return `<style>@keyframes ${id} { from { transform: translate(${from.x - to.x}px, ${from.y - to.y}px); } to { transform: none; } }</style>` + cursorHtml(to.x, to.y, size, `animation: ${id} ${ms}ms cubic-bezier(.5, 0, .3, 1) both;`);
  }
  var Cursor = class {
    #x = 0;
    #y = 0;
    #overlay = null;
    /** The last click, while its press or ripple may still be playing: redraws continue it, so it isn't cut. */
    #click = null;
    #presenterPage;
    constructor(presenterPage) {
      this.#presenterPage = presenterPage;
    }
    /** Where the fingertip is, or `undefined` when the pointer isn't on screen. */
    get position() {
      return this.#overlay ? { x: this.#x, y: this.#y } : void 0;
    }
    /** Shows the pointer at `at`, kept inside the viewport, or at its center, unless it's already on screen. */
    async show(at) {
      const presenterPage = this.#presenterPage;
      if (this.#overlay || presenterPage.disposed) return;
      const { width, height } = await presenterPage.viewport();
      if (at) this.#setPosition(Math.min(Math.max(at.x, 0), width), Math.min(Math.max(at.y, 0), height));
      else this.#setPosition(width / 2, height / 2);
      this.#overlay = await presenterPage.show(cursorHtml(this.#x, this.#y, presenterPage.options.cursorSize));
    }
    /** Removes the pointer from the screen; the next `show()` brings it back. */
    async hide() {
      const overlay = this.#overlay;
      this.#overlay = null;
      this.#click = null;
      await disposeOverlay(overlay);
    }
    /**
     * Draws the pointer at (x, y) right away, replacing the one on screen, if any, e.g. to bring it over a dialog. A
     * click still playing goes on in the new drawing, unless `withClick` is false.
     */
    async drawAt(x, y, withClick = true) {
      const previous = this.#overlay;
      this.#overlay = await this.#presenterPage.show(this.#html(x, y, withClick));
      this.#setPosition(x, y);
      await disposeOverlay(previous);
    }
    /** The pointer as it's drawn now, with the click still playing, if any: for an overlay that must cover it. */
    html() {
      return this.#html(this.#x, this.#y, true);
    }
    #html(x, y, withClick) {
      const presenterPage = this.#presenterPage;
      const { cursorSize } = presenterPage.options;
      const click = this.#click;
      const ms = (value) => presenterPage.ms(value);
      const elapsed = click ? Date.now() - click.start : Number.POSITIVE_INFINITY;
      if (!withClick || !click || elapsed >= ms(PRESS_DOWN_MS + RIPPLE_MS)) return cursorHtml(x, y, cursorSize);
      const id = presenterPage.nextId("continued-click");
      const color = this.#rippleColor();
      if (click.x === x && click.y === y) return clickHtml(id, x, y, cursorSize, color, ms, elapsed);
      const ripple = rippleHtml(`${id}-ripple`, click.x, click.y, color, ms(RIPPLE_MS), ms(PRESS_DOWN_MS) - elapsed);
      return cursorHtml(x, y, cursorSize) + ripple;
    }
    #rippleColor() {
      const { options } = this.#presenterPage;
      return options.ripple ?? options.highlight.caption;
    }
    async moveTo(x, y) {
      const presenterPage = this.#presenterPage;
      const { options } = presenterPage;
      await this.show();
      const from = { x: this.#x, y: this.#y };
      const moving = await presenterPage.show(
        moveHtml(presenterPage.nextId("move"), from, { x, y }, options.cursorSize, presenterPage.ms(options.moveMs))
      );
      await disposeOverlay(this.#overlay);
      this.#click = null;
      await presenterPage.wait(options.moveMs);
      this.#overlay = await presenterPage.show(cursorHtml(x, y, options.cursorSize));
      await disposeOverlay(moving);
      this.#setPosition(x, y);
    }
    /** Moves the real mouse to the pointer, so the page's hover state follows the pointer viewers see. */
    async syncMouse() {
      if (this.#overlay) await this.#presenterPage.page.mouse.move(this.#x, this.#y);
    }
    /**
     * Moves the real mouse off the page, so nothing in it shows hover. For a drawn dialog: the real one would cover the
     * page, and the trigger, often a menu item that closes, would leave the mouse hovering whatever was behind it.
     */
    async parkMouse() {
      await this.#presenterPage.page.mouse.move(-1, -1);
    }
    async click(visible, caption) {
      await this.press(visible, "click", caption);
      await visible.click();
      await this.#presenterPage.wait(900);
      return "Clicked.";
    }
    /**
     * Moves the pointer to the element (showing the caption, if any) and presses it, without acting on the page. Returns
     * shortly after the ripple starts, when the real click should follow.
     */
    async press(visible, method, caption) {
      await this.show();
      await this.#presenterPage.pauseAtStart();
      await this.#pointAt(visible, method, caption);
      await this.tap();
      await this.#presenterPage.wait(CLICK_DELAY_MS);
    }
    /** Presses where the pointer is, with a ripple, and returns when the hand is at its lowest. */
    async tap() {
      const presenterPage = this.#presenterPage;
      const { options } = presenterPage;
      const previous = this.#overlay;
      this.#overlay = await presenterPage.show(
        clickHtml(
          presenterPage.nextId("click"),
          this.#x,
          this.#y,
          options.cursorSize,
          this.#rippleColor(),
          (value) => presenterPage.ms(value)
        )
      );
      this.#click = { x: this.#x, y: this.#y, start: Date.now() };
      await disposeOverlay(previous);
      await presenterPage.wait(PRESS_DOWN_MS);
    }
    async hover(visible, caption) {
      const presenterPage = this.#presenterPage;
      await this.show();
      await presenterPage.pauseAtStart();
      await this.#pointAt(visible, "hover", caption);
      await visible.hover();
      await presenterPage.wait(900);
      return "Hovered.";
    }
    async fill(visible, text, caption) {
      await this.click(visible, caption);
      await visible.fill("");
      await visible.pressSequentially(text, { delay: this.#presenterPage.ms(100) });
      await this.#presenterPage.wait(900);
      return "Filled.";
    }
    #setPosition(x, y) {
      this.#x = x;
      this.#y = y;
    }
    /**
     * Moves the pointer to the element. With a caption, shows it next to the element and waits until it has been read
     * and faded out, so it isn't left in a stale spot when the action changes the layout.
     */
    async #pointAt(visible, method, caption) {
      const presenterPage = this.#presenterPage;
      const measured = caption ? await measureCaption(presenterPage, caption) : void 0;
      await scrollTo(presenterPage, visible, method, measured ? captionRoom(measured.size) : CAPTION_ROOM);
      const box = await visible.boundingBox();
      if (!box) throw new Error(`${method}: ${visible.toString()} has no bounding box`);
      await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
      await this.syncMouse();
      await presenterPage.wait(300);
      if (!caption) return;
      const holdMs = holdTime(caption);
      await showCaption(presenterPage, caption, [box], presenterPage.options.highlight, holdMs, false, measured);
      await presenterPage.wait(holdMs);
    }
  };

  // src/actions-log.ts
  var ActionsLog = class {
    entries = [];
    #registries = /* @__PURE__ */ new Map();
    #nextId = 0;
    async dispose() {
      await Promise.all([...this.#registries.values()].map(({ ids }) => ids.dispose().catch(() => {
      })));
      this.#registries.clear();
    }
    /** Keep IDs local to the presenter without adding properties to the page or retaining detached elements. */
    async #containerId(scroller, { timeOrigin, url }) {
      const frame = await frameOf(scroller);
      if (!frame) throw new Error("Missing scroller frame");
      let registry = this.#registries.get(frame);
      if (!registry || registry.timeOrigin !== timeOrigin || registry.url !== url) {
        await registry?.ids.dispose().catch(() => {
        });
        const ids = await scroller.evaluateHandle(() => /* @__PURE__ */ new WeakMap());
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
        { ids: registry.ids, next: this.#nextId++ }
      );
    }
    /** Records the target before scrolling and the net scroll of its scroller once the action finishes. */
    async measure(scroller, { method, caption, box, cursorSize }, action) {
      let scrollDuringHighlight = false;
      const run = () => action(() => {
        scrollDuringHighlight = true;
      });
      if (!box) return run();
      const before = await scrollPosition(scroller, box).catch(() => void 0);
      if (!before) return run();
      const id = await this.#containerId(scroller, before);
      const container = {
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
        maxScrollTop: before.maxScroll
      };
      const highlighting = method === "highlight" || method === "highlightPageHeading";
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
        height: Math.max(box.y + box.height, tipY + clearance) - top
      };
      const result = await run();
      const after = await scrollPosition(scroller).catch(() => void 0);
      const sameDocument = after?.timeOrigin === before.timeOrigin && after.url === before.url;
      this.entries.push({
        method,
        ...caption === void 0 ? {} : { caption },
        container,
        area,
        scrollX: sameDocument ? after.scrollX - before.scrollX : 0,
        scrollY: sameDocument ? after.scrollY - before.scrollY : 0,
        scrollDuringHighlight
      });
      return result;
    }
  };
  async function scrollPosition(scroller, target) {
    const [bounds, document2] = await Promise.all([
      scrollBounds(scroller, target),
      scroller.evaluate(() => ({ timeOrigin: performance.timeOrigin, url: location.href }))
    ]);
    return { ...bounds, ...document2 };
  }

  // src/options.ts
  var DEFAULT_FONT = "system-ui, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";
  var DEFAULTS = {
    highlight: { caption: "#facc15", fill: "rgba(250, 204, 21, .38)" },
    error: { caption: "#f87171", fill: "rgba(248, 113, 113, .38)" },
    ripple: void 0,
    font: DEFAULT_FONT,
    cursorSize: 40,
    speed: 1,
    moveMs: 800,
    fadeMs: 450,
    startPauseMs: 1500,
    enabled: "auto"
  };
  function resolveOptions(base, options) {
    const { speed } = options;
    if (speed !== void 0 && !(Number.isFinite(speed) && speed > 0))
      throw new Error(`speed must be a finite number above 0, got ${speed}`);
    const defined = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== void 0));
    const { colors, ...rest } = options;
    return {
      ...base,
      ...defined(rest),
      highlight: { ...base.highlight, ...defined(colors?.highlight) },
      error: { ...base.error, ...defined(colors?.error) },
      ripple: colors?.ripple ?? base.ripple
    };
  }

  // src/dialogs/common.ts
  var DIALOG_TIMEOUT = 5e3;
  async function clickFor(presenterPage, event, visible, noEvent) {
    const waiting = presenterPage.page.waitForEvent(event, { timeout: DIALOG_TIMEOUT });
    const clicked = visible.click();
    clicked.catch(() => {
    });
    const opened = await waiting.catch(async (error) => {
      await clicked;
      throw new Error(`click: clicking ${visible.toString()} ${noEvent} within ${DIALOG_TIMEOUT / 1e3}s`, {
        cause: error
      });
    });
    return { opened, clicked };
  }

  // src/dialogs/panel.ts
  var FONT_SIZE = 22;
  var LINE_HEIGHT = 29;
  var MAX_LINES = 6;
  var PADDING = 24;
  var TITLE_HEIGHT = 56;
  var GAP = 16;
  var FIELD_HEIGHT = 56;
  var BUTTONS_HEIGHT = 88;
  var BUTTON = { width: 120, height: 52 };
  var LIST_PADDING = 6;
  var ROW_PADDING = 12;
  var ROW_GAP = 12;
  var TEXT = "#1f1f1f";
  var BLUE = "#0b57d0";
  var MAX_WIDTH = 560;
  var LIST_MAX_WIDTH = 760;
  var LIST_VIEWPORT_SHARE = 0.7;
  function lineCount(text, width) {
    const perLine = Math.max(1, Math.floor(width / (FONT_SIZE * 0.55)));
    const lines = text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
    return Math.min(lines, MAX_LINES);
  }
  function layout(viewport, content) {
    const count = content.rows?.length ?? 0;
    const width = count ? Math.min(Math.max(viewport.width * 0.7, 360), LIST_MAX_WIDTH, viewport.width - 32) : Math.min(Math.max(viewport.width * 0.6, 360), MAX_WIDTH, viewport.width - 32);
    const inner = width - 2 * PADDING;
    const messageHeight = content.message ? lineCount(content.message, inner) * LINE_HEIGHT + GAP : 0;
    const fieldHeight = content.field ? FIELD_HEIGHT + GAP : 0;
    const listChrome = count ? 2 * LIST_PADDING + GAP : 0;
    const fixed = 2 * PADDING + TITLE_HEIGHT + messageHeight + fieldHeight + listChrome + BUTTONS_HEIGHT;
    const rowHeight = count ? Math.max(32, Math.min(56, (viewport.height - 32 - fixed) / count)) : 0;
    const rowsHeight = count * rowHeight;
    const listRoom = count ? Math.max(rowsHeight, viewport.height * LIST_VIEWPORT_SHARE - fixed) : 0;
    const height = fixed + listRoom;
    const panel = { x: (viewport.width - width) / 2, y: Math.max(16, (viewport.height - height) / 2), width, height };
    const x = panel.x + PADDING;
    let y = panel.y + PADDING + TITLE_HEIGHT;
    const result = { panel, rows: [], buttons: [] };
    if (content.message) {
      result.message = { x, y, width: inner, height: messageHeight - GAP };
      y += messageHeight;
    }
    if (content.field) {
      result.field = { x, y, width: inner, height: FIELD_HEIGHT };
      y += fieldHeight;
    }
    if (count) {
      result.list = { x, y, width: inner, height: listRoom + 2 * LIST_PADDING };
      const rowWidth = inner - 2 * LIST_PADDING;
      for (let i = 0; i < count; i++)
        result.rows.push({
          x: x + LIST_PADDING,
          y: y + LIST_PADDING + i * rowHeight,
          width: rowWidth,
          height: rowHeight
        });
    }
    const buttonY = panel.y + height - PADDING - BUTTON.height;
    const right = panel.x + width - PADDING;
    result.buttons = content.buttons.map((_, i, all) => ({
      x: right - (all.length - i) * BUTTON.width - (all.length - 1 - i) * GAP,
      y: buttonY,
      ...BUTTON
    }));
    return result;
  }
  var center = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  var position = (box) => `position:absolute; left:${box.x}px; top:${box.y}px; width:${box.width}px; height:${box.height}px; box-sizing:border-box;`;
  var SHOW_MS = 450;
  var HIDE_MS = 350;
  var AFTER_PRESS_MS = 100;
  function motionCss(id, direction) {
    if (direction === "in")
      return `@keyframes ${id}-backdrop { from { opacity: 0; } }@keyframes ${id}-card { from { opacity: 0; transform: translateY(12px) scale(.96); } }`;
    return `@keyframes ${id}-backdrop { to { opacity: 0; } }@keyframes ${id}-card { to { opacity: 0; transform: translateY(6px) scale(.97); } }`;
  }
  function panelHtml(id, ms, boxes, content, font, direction, extra = "") {
    const { panel, message, field, list, rows, buttons } = boxes;
    const timing = direction === "in" ? `${ms}ms cubic-bezier(.2, .8, .2, 1) both` : `${ms}ms cubic-bezier(.4, 0, .2, 1) both`;
    const kind = (i) => i < buttons.length - 1 ? "secondary" : content.primaryDisabled ? "disabled" : "primary";
    return `<style>${motionCss(id, direction)}</style><div style="position:absolute; inset:0; ${textStyle(font)}"><div style="position:absolute; inset:0; background:rgba(0,0,0,.4); animation:${id}-backdrop ${timing}"></div><div style="position:absolute; inset:0; transform-origin:${panel.x + panel.width / 2}px ${panel.y + panel.height / 2}px; animation:${id}-card ${timing}"><div style="${position(panel)} background:#fff; border:1px solid rgba(0,0,0,.18); border-radius:20px; box-shadow:0 8px 28px rgba(0,0,0,.3)"></div><div style="position:absolute; left:${panel.x + PADDING}px; top:${panel.y + PADDING}px; width:${panel.width - 2 * PADDING}px; font-size:26px; line-height:32px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${escapeHtml(content.title)}</div>` + (message ? `<div style="${position(message)} white-space:pre-wrap; overflow-wrap:anywhere; overflow:hidden">${escapeHtml(content.message ?? "")}</div>` : "") + (field ? fieldHtml(field, "", false, font) : "") + (list ? `<div style="${position(list)} border:1px solid #c4c7c5; border-radius:8px"></div>` : "") + rows.map((box, i) => rowHtml(box, content.rows?.[i] ?? "")).join("") + buttons.map((box, i) => buttonHtml(box, content.buttons[i] ?? "", kind(i))).join("") + extra + `</div></div>`;
  }
  var BUTTON_COLORS = {
    primary: `background:${BLUE}; color:#fff;`,
    secondary: "background:#d3e3fd; color:#041e49;",
    disabled: "background:#e3e3e3; color:#9a9a9a;"
  };
  var textStyle = (font) => `font:400 ${FONT_SIZE}px/${LINE_HEIGHT}px ${font}; color:${TEXT};`;
  var rowHtml = (box, html, style = "") => `<div style="${position(box)} display:flex; align-items:center; gap:${ROW_GAP}px; padding:0 ${ROW_PADDING}px; ${style}">${html}</div>`;
  function buttonHtml(box, label, kind) {
    return `<div style="${position(box)} display:flex; align-items:center; justify-content:center; border-radius:999px; font-weight:500; ${BUTTON_COLORS[kind]}">${escapeHtml(label)}</div>`;
  }
  async function textWidths(presenterPage, font, texts) {
    return await presenterPage.page.evaluate(
      ({ font: font2, texts: texts2 }) => {
        const context = document.createElement("canvas").getContext("2d");
        if (!context) throw new Error("no canvas 2d context");
        context.font = font2;
        return texts2.map((text) => context.measureText(text).width);
      },
      { font: `400 ${FONT_SIZE}px ${font}`, texts }
    );
  }
  function fieldHtml(box, text, focused, font) {
    const caret = focused ? `<span style="display:inline-block; width:2px; height:28px; background:${TEXT}"></span>` : "";
    return `<div style="${position(box)} display:flex; align-items:center; padding:0 14px; ${textStyle(font)} background:#fff; border-radius:8px; white-space:pre; overflow:hidden;` + (focused ? ` border:2px solid ${BLUE};` : " border:1px solid #747775;") + `">${escapeHtml(text)}${caret}</div>`;
  }
  async function withPanel(presenterPage, content, act) {
    const { cursor } = presenterPage;
    const boxes = layout(await presenterPage.viewport(), content);
    const font = presenterPage.options.font;
    const layers = /* @__PURE__ */ new Map();
    const show = async (html, settled = html) => {
      const overlay = await presenterPage.show(html);
      layers.set(overlay, settled);
      return {
        dispose: async () => {
          layers.delete(overlay);
          await overlay.dispose();
        },
        [Symbol.asyncDispose]: () => overlay[Symbol.asyncDispose]()
      };
    };
    let base = null;
    let closing = null;
    try {
      base = await presenterPage.show(
        panelHtml(presenterPage.nextId("dialog"), presenterPage.ms(SHOW_MS), boxes, content, font, "in")
      );
      const at = cursor.position;
      if (at) await cursor.drawAt(at.x, at.y);
      await presenterPage.wait(1500);
      await act({ ...boxes, font, show });
      const end = cursor.position;
      const pointer = end ? cursor.html() : "";
      const settled = [...layers.values()].join("");
      const id = presenterPage.nextId("dialog");
      closing = await presenterPage.show(
        panelHtml(id, presenterPage.ms(HIDE_MS), boxes, content, font, "out", settled) + pointer
      );
      await Promise.all([base, ...layers.keys()].map(disposeOverlay));
      base = null;
      layers.clear();
      if (end) await cursor.drawAt(end.x, end.y, false);
      await presenterPage.wait(HIDE_MS);
      if (end) await cursor.drawAt(end.x, end.y);
    } finally {
      await Promise.all([base, closing, ...layers.keys()].map(disposeOverlay));
    }
  }
  async function press(presenterPage, panel, box, pressed, at = center(box)) {
    const { x, y } = at;
    await presenterPage.cursor.moveTo(x, y);
    await presenterPage.wait(200);
    if (pressed) {
      const id = presenterPage.nextId("pressed");
      await panel.show(
        `<style>@keyframes ${id} { to { visibility: visible; } }</style><div style="visibility:hidden; animation:${id} 0s ${presenterPage.ms(PRESS_DOWN_MS)}ms forwards">${pressed}</div>`,
        pressed
      );
    }
    await presenterPage.cursor.tap();
  }
  async function pressButton(presenterPage, panel, which) {
    const button = which === "primary" ? panel.buttons.at(-1) : panel.buttons[0];
    await press(presenterPage, panel, button);
    await presenterPage.wait(AFTER_PRESS_MS);
  }

  // src/dialogs/js-dialog.ts
  async function pageSays(presenterPage) {
    const host = await presenterPage.page.evaluate(() => location.host);
    return host ? `${host} says` : "This page says";
  }
  async function clickToAnswer(presenterPage, visible, caption, expected, draw) {
    if (presenterPage.enabled) {
      await presenterPage.cursor.press(visible, "click", caption);
      await presenterPage.wait(AFTER_PRESS_MS);
      await draw(presenterPage, expected);
    }
    const { opened: dialog, clicked } = await clickFor(
      presenterPage,
      "dialog",
      visible,
      `opened no "${expected.type}" dialog`
    );
    const problem = dialog.type() !== expected.type ? `expected ${expected.type === "alert" ? "an" : "a"} "${expected.type}" dialog, a "${dialog.type()}" one opened: ${JSON.stringify(dialog.message())}` : expected.type !== "beforeunload" && dialog.message().trim() !== expected.message.trim() ? `the "${expected.type}" dialog says ${JSON.stringify(dialog.message())}, expected ${JSON.stringify(expected.message)}` : void 0;
    const accept = !problem && (expected.type === "alert" || expected.accept);
    if (!accept) await dialog.dismiss();
    else if (expected.type === "prompt" && expected.accept) await dialog.accept(expected.text);
    else await dialog.accept();
    await clicked;
    if (problem) throw new Error(`click: ${problem}; it was dismissed`);
    if (presenterPage.enabled) {
      await presenterPage.cursor.parkMouse();
      await presenterPage.wait(900);
    }
    return `Clicked, ${accept ? "accepted" : "dismissed"} the "${expected.type}" dialog.`;
  }

  // src/dialogs/alert.ts
  var alert = {
    fields: { message: "string" },
    example: (message) => `{ type: 'alert', message: ${JSON.stringify(message)} }`,
    click: (presenterPage, visible, caption, dialog) => clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const content = { title: await pageSays(presenterPage), message: dialog.message, buttons: ["OK"] };
      await withPanel(presenterPage, content, (panel) => pressButton(presenterPage, panel, "primary"));
    })
  };

  // src/dialogs/beforeunload.ts
  var CONTENT = { title: "Leave site?", message: "Changes you made may not be saved.", buttons: ["Cancel", "Leave"] };
  var beforeunload = {
    fields: { accept: "boolean" },
    example: () => "{ type: 'beforeunload', accept: true }",
    click: (presenterPage, visible, caption, dialog) => clickToAnswer(
      presenterPage,
      visible,
      caption,
      dialog,
      () => withPanel(
        presenterPage,
        CONTENT,
        (panel) => pressButton(presenterPage, panel, dialog.accept ? "primary" : "cancel")
      )
    )
  };

  // src/dialogs/confirm.ts
  var confirm = {
    fields: { message: "string", accept: "boolean" },
    example: (message) => `{ type: 'confirm', message: ${JSON.stringify(message)}, accept: true }`,
    click: (presenterPage, visible, caption, dialog) => clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const content = { title: await pageSays(presenterPage), message: dialog.message, buttons: ["Cancel", "OK"] };
      await withPanel(
        presenterPage,
        content,
        (panel) => pressButton(presenterPage, panel, dialog.accept ? "primary" : "cancel")
      );
    })
  };

  // src/dialogs/prompt.ts
  var prompt = {
    fields: { message: "string", accept: "boolean", text: "string" },
    shape: "{ type: 'prompt', message: string, accept: true, text: string } or { type: 'prompt', message: string, accept: false }",
    example: (message) => `{ type: 'prompt', message: ${JSON.stringify(message)}, accept: true, text: '…' }`,
    click: (presenterPage, visible, caption, dialog) => clickToAnswer(presenterPage, visible, caption, dialog, async () => {
      const title = await pageSays(presenterPage);
      const content = { title, message: dialog.message, field: true, buttons: ["Cancel", "OK"] };
      await withPanel(presenterPage, content, async (panel) => {
        if (dialog.accept) await type(presenterPage, panel, dialog.text);
        await pressButton(presenterPage, panel, dialog.accept ? "primary" : "cancel");
      });
    })
  };
  async function type(presenterPage, panel, text) {
    const { cursor } = presenterPage;
    const field = panel.field;
    if (!field) return;
    await press(presenterPage, panel, field);
    let previous = null;
    for (let i = 0; i <= text.length; i++) {
      const shown = await panel.show(fieldHtml(field, text.slice(0, i), true, panel.font));
      const at = cursor.position;
      if (at) await cursor.drawAt(at.x, at.y);
      await disposeOverlay(previous);
      previous = shown;
      await presenterPage.wait(100);
    }
    await presenterPage.wait(400);
  }

  // src/dialogs/upload.ts
  var ICON_WIDTH = 26;
  var FILE_ICON = `<svg style="position:static; width:${ICON_WIDTH}px; height:30px; flex:none" viewBox="0 0 22 26" fill="none" stroke="#8e918f" stroke-width="1.2" stroke-linejoin="round"><path d="M2 1.5h12l6 6v17H2z" fill="#fff"/><path d="M14 1.5v6h6" fill="#e8eaed"/><path d="M5 11h12M5 14h12M5 17h12M5 20h9" stroke="#c4c7c5"/></svg>`;
  var MAX_NAME_LENGTH = 40;
  var NAME_MARGIN = 8;
  var fileName = (file) => truncateMiddle(baseName(file), MAX_NAME_LENGTH);
  var fileRowHtml = (file) => `${FILE_ICON}<span style="white-space:pre; overflow:hidden">${escapeHtml(fileName(file))}</span>`;
  function pickPoints(rows, widths) {
    let x;
    return rows.map((row, i) => {
      const start = row.x + ROW_PADDING + ICON_WIDTH + ROW_GAP;
      const end = Math.min(start + (widths[i] ?? 0), row.x + row.width - ROW_PADDING);
      if (x === void 0 || x < start + NAME_MARGIN || x > end - NAME_MARGIN) x = (start + end) / 2;
      return { x, y: row.y + row.height / 2 };
    });
  }
  function selectedHtml(panel, i, file) {
    const row = panel.rows[i];
    if (!row) return "";
    return rowHtml(row, fileRowHtml(file), `${textStyle(panel.font)} background:#2a62d6; color:#fff;`);
  }
  var upload = {
    fields: { files: "string | string[]" },
    example: () => "{ type: 'upload', files }",
    async click(presenterPage, visible, caption, dialog) {
      const files = typeof dialog.files === "string" ? [dialog.files] : dialog.files;
      if (presenterPage.enabled) await presenterPage.cursor.press(visible, "click", caption);
      const { opened: chooser, clicked } = await clickFor(
        presenterPage,
        "filechooser",
        visible,
        "opened no file chooser"
      );
      await clicked;
      if (files.length > 1 && !chooser.isMultiple())
        throw new Error(`click: the file chooser takes one file, got ${files.length}`);
      if (presenterPage.enabled) {
        await presenterPage.cursor.parkMouse();
        await presenterPage.wait(AFTER_PRESS_MS);
        const title = files.length > 1 ? "Choose files" : "Choose a file";
        await withPanel(
          presenterPage,
          { title, rows: files.map(fileRowHtml), buttons: ["Cancel", "Open"], primaryDisabled: true },
          async (panel) => {
            const open = panel.buttons.at(-1);
            const points = pickPoints(panel.rows, await textWidths(presenterPage, panel.font, files.map(fileName)));
            for (const [i, row] of panel.rows.entries()) {
              const enable = i === 0 && open ? `<div style="${textStyle(panel.font)}">${buttonHtml(open, "Open", "primary")}</div>` : "";
              await press(presenterPage, panel, row, selectedHtml(panel, i, files[i] ?? "") + enable, points[i]);
              await presenterPage.wait(500);
            }
            await pressButton(presenterPage, panel, "primary");
          }
        );
      }
      await chooser.setFiles(files);
      if (presenterPage.enabled) await presenterPage.wait(900);
      return files.length === 1 ? `Clicked, uploaded ${baseName(files[0] ?? "")}.` : `Clicked, uploaded ${files.length} files.`;
    }
  };

  // src/dialogs/index.ts
  var SPECS = {
    upload,
    alert,
    confirm,
    prompt,
    beforeunload
  };
  var TYPES = Object.keys(SPECS);
  var isType = (type2) => TYPES.includes(type2);
  var specOf = (type2) => SPECS[type2];
  function clickWithDialog(presenterPage, visible, caption, dialog) {
    return specOf(dialog.type).click(presenterPage, visible, caption, dialog);
  }
  function dialogExample(type2, message = "") {
    return isType(type2) ? specOf(type2).example(message) : `{ type: '${type2}', … }`;
  }
  function shape(type2) {
    const { fields, shape: shape2 } = specOf(type2);
    return shape2 ?? `{ type: '${type2}', ${Object.entries(fields).map(([name, value]) => `${name}: ${value}`).join(", ")} }`;
  }
  function validateDialog(dialog) {
    if (dialog === void 0) return void 0;
    const fail = (problem, type3) => {
      const expected = type3 ? shape(type3) : `{ type: ${TYPES.map((t) => `'${t}'`).join(" | ")}, … }`;
      throw new Error(`click: ${problem}; the dialog option is ${expected}`);
    };
    if (typeof dialog !== "object" || dialog === null || Array.isArray(dialog)) return fail("dialog is not an object");
    const { type: type2, ...rest } = dialog;
    if (!isType(type2)) return fail(`unknown dialog type ${JSON.stringify(type2)}`);
    const known = specOf(type2).fields;
    const check = (problem) => fail(problem, type2);
    for (const name of Object.keys(rest)) if (!(name in known)) check(`"${type2}" has no field "${name}"`);
    for (const [name, value] of Object.entries(known)) {
      if (type2 === "prompt" && name === "text" && rest.accept !== true) {
        if ("text" in rest) check('"text" goes only with accept: true');
        continue;
      }
      if (!(name in rest)) check(`"${type2}" needs "${name}"`);
      const field = rest[name];
      const ok = value === "boolean" ? typeof field === "boolean" : value === "string" ? typeof field === "string" : typeof field === "string" || Array.isArray(field) && field.every((item) => typeof item === "string");
      if (!ok) check(`"${name}" must be ${value}`);
    }
    if (type2 === "upload") {
      const files = typeof rest.files === "string" ? [rest.files] : rest.files;
      if (!files.length) check("no files given");
      const relative = files.find((path) => !isAbsolutePath(path));
      if (relative) throw new Error(`click: file paths must be absolute, got "${relative}"`);
    }
    return dialog;
  }

  // src/dialog-guard.ts
  var EVENTS = ["filechooser", "dialog"];
  var DialogGuard = class {
    #emitter;
    #page;
    #depth = 0;
    #saved = [];
    #error;
    #own = {
      filechooser: (chooser) => this.#onFileChooser(chooser),
      dialog: (dialog) => this.#onDialog(dialog)
    };
    constructor(page) {
      this.#emitter = page;
      this.#page = page;
    }
    /** Turns the guard on; calls nest, and only the outermost `exit()` turns it off. */
    enter() {
      if (this.#depth++) return;
      for (const event of EVENTS) {
        this.#emitter.on(event, this.#own[event]);
        for (const listener of this.#emitter.rawListeners(event)) {
          if (listener === this.#own[event]) continue;
          this.#saved.push([event, listener]);
          this.#emitter.off(event, listener);
        }
      }
    }
    /** Turns the guard off after the outermost `enter()`, giving the CLI its listeners back. */
    exit() {
      if (!this.#depth || --this.#depth) return;
      for (const [event, listener] of this.#saved) this.#emitter.on(event, listener);
      this.#saved = [];
      for (const event of EVENTS) this.#emitter.off(event, this.#own[event]);
    }
    /** Throws the error of a file chooser or dialog that opened while nothing in the code was waiting for it. */
    throwIfUnexpected() {
      const error = this.#error;
      this.#error = void 0;
      if (error) throw error;
    }
    /**
     * Waits for a chooser or dialog that the last action opened: its event comes just after the action resolves, but
     * before a round trip to the page. Capped, as a page that a dialog blocks doesn't answer.
     */
    async settle() {
      const roundTrip = this.#page.evaluate(() => 0).catch(() => 0);
      await Promise.race([roundTrip, new Promise((resolve) => setTimeout(resolve, 200))]);
    }
    /** The code handles the event itself when it listens too: a click declaring it, or e.g. `page.once('dialog')`. */
    #handledByCode(event) {
      return this.#emitter.listenerCount(event) > 1;
    }
    #onFileChooser(_chooser) {
      if (this.#handledByCode("filechooser")) return;
      this.#error ??= new Error(
        `A file chooser opened. Declare it on the click that opens it: presenter.click(trigger, caption, { dialog: ${dialogExample("upload")} }).`
      );
    }
    #onDialog(dialog) {
      if (this.#handledByCode("dialog")) return;
      dialog.dismiss().catch(() => {
      });
      this.#error ??= new Error(
        `An unexpected "${dialog.type()}" dialog opened and was dismissed: ${JSON.stringify(dialog.message())}. If it's expected, declare it on the click that opens it: presenter.click(trigger, caption, { dialog: ${dialogExample(dialog.type(), dialog.message())} }).`
      );
    }
  };

  // src/find-page-heading.ts
  var MAX_LEVEL = 2;
  async function findPageHeading(page) {
    const headings = page.locator('h1, h2, h3, h4, h5, h6, [role="heading"]');
    const index = await headings.evaluateAll((elements, maxLevel) => {
      const covered = (el, rect) => {
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
        const hit = document.elementFromPoint(x, y);
        return !!hit && !el.contains(hit);
      };
      const visible = elements.map((el, index2) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const level = Number(el.getAttribute("aria-level") ?? el.tagName.slice(1)) || 2;
        return { el, index: index2, level, rect: range.getBoundingClientRect(), text: el.textContent?.trim() };
      }).filter(
        ({ el, level, rect, text }) => level <= maxLevel && text && rect.width > 0 && rect.height > 0 && !covered(el, rect)
      );
      const top = Math.min(...visible.map(({ level }) => level));
      const [only, other] = visible.filter(({ level }) => level === top);
      return only && !other ? only.index : -1;
    }, MAX_LEVEL);
    return index < 0 ? null : headings.nth(index);
  }

  // src/highlight.ts
  var DRAG_GAP = 8;
  function areaOf(boxes, gap = DRAG_GAP) {
    if (!boxes.length) throw new Error("areaOf: no boxes");
    const left = Math.min(...boxes.map((b) => b.x)) - gap;
    const top = Math.min(...boxes.map((b) => b.y)) - gap;
    const right = Math.max(...boxes.map((b) => b.x + b.width)) + gap;
    const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + gap;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }
  var HIGHLIGHT_SCROLL_PX_PER_SECOND = 600;
  function dragDuration(area, scrollDistance) {
    const base = Math.min(1800, Math.max(700, 500 + Math.hypot(area.width, area.height)));
    return Math.round(base + scrollDistance * 1e3 / HIGHLIGHT_SCROLL_PX_PER_SECOND);
  }
  function scrollingProgress(t) {
    const ramp = 0.15;
    const speed = 1 / (1 - ramp);
    if (t < ramp) return speed * t * t / (2 * ramp);
    if (t > 1 - ramp) return 1 - speed * (1 - t) ** 2 / (2 * ramp);
    return speed * (t - ramp / 2);
  }
  function dragState(progress, { area, scroll0, maxScroll, lowestTip, top: visibleTop }) {
    const yInPage = scroll0 + area.y + area.height * progress;
    const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - lowestTip));
    const y = yInPage - scroll;
    const top = Math.max(area.y - (scroll - scroll0), visibleTop);
    return { x: area.x + area.width * progress, y, top, scroll };
  }
  function dragHtml(id, area, steps, ms, fadeDelay, fadeMs, palette, cursorSize) {
    const last = steps.at(-1);
    if (!last) throw new Error("dragHtml needs at least one animation step");
    const end = last[1];
    const frames = (css) => steps.map(([t, st]) => `${(t * 100).toFixed(2)}% { ${css(st)} }`).join(" ");
    return `<style>@keyframes ${id}-rect { ${frames((st) => `top:${st.top}px; width:${st.x - area.x}px; height:${Math.max(0, st.y - st.top)}px;`)} }@keyframes ${id}-hand { ${frames((st) => `transform:translate(${st.x - end.x}px, ${st.y - end.y}px);`)} }@keyframes ${id}-out { to { opacity: 0; } }</style><div style="position:absolute; left:${area.x}px; background:${palette.fill}; border-radius:4px; animation:${id}-rect ${ms}ms linear both, ${id}-out ${fadeMs}ms ${fadeDelay}ms both"></div>` + cursorHtml(end.x, end.y, cursorSize, `animation:${id}-hand ${ms}ms linear both;`);
  }
  async function elementArea(element, area) {
    const view = await frameViewOf(await frameOf(element));
    const box = await element.evaluate((el, area2) => {
      const toBox = (r) => r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
      const elementBox = toBox(el.getBoundingClientRect());
      const transparent = (color) => color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color);
      const behind = () => {
        for (let a = el.parentElement; a; a = a.parentElement) {
          const bg = getComputedStyle(a).backgroundColor;
          if (!transparent(bg)) return bg;
        }
        return "rgb(255, 255, 255)";
      };
      const drawsBox = () => {
        const style = getComputedStyle(el);
        const drawn = /^(input|textarea|select|button|img|svg|video|canvas|iframe)$/i.test(el.tagName);
        const background = style.backgroundImage !== "none" || !transparent(style.backgroundColor) && style.backgroundColor !== behind();
        const border = ["Left", "Right"].some(
          (side) => parseFloat(style[`border${side}Width`]) > 0 && !["none", "hidden"].includes(style[`border${side}Style`]) && !transparent(style[`border${side}Color`])
        );
        const outline = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
        return drawn || background || border || outline || style.boxShadow !== "none";
      };
      if (area2 === "auto" && drawsBox()) return elementBox;
      const range = document.createRange();
      range.selectNodeContents(el);
      return toBox(range.getBoundingClientRect()) ?? elementBox;
    }, area);
    return box && view ? { ...box, x: box.x + view.x, y: box.y + view.y } : box;
  }
  async function boxesOf(visible, area) {
    const elements = await visible.all();
    const whole = area === "box" || area === "auto" && elements.length > 1;
    const boxes = [];
    for (const el of elements) {
      const elBox = whole ? await el.boundingBox() : await elementArea(el, area === "text" ? "text" : "auto").catch(() => el.boundingBox());
      if (elBox) boxes.push(elBox);
    }
    return boxes;
  }
  async function dragSelect(presenterPage, scroller, area, bottomDistance, onDragScroll, fadeOutAfter, colors) {
    const { cursor, options } = presenterPage;
    await cursor.moveTo(area.x, area.y);
    await presenterPage.wait(150);
    const bounds = await scrollBounds(scroller, area);
    const scroll0 = bounds.scrollY;
    const maxScroll = Math.max(scroll0, bounds.maxScroll);
    assertInView(area, bounds, "highlight: the selection", maxScroll - scroll0, DRAG_GAP + 1);
    const context = { area, scroll0, maxScroll, lowestTip: bounds.bottom - bottomDistance, top: bounds.top };
    const end = dragState(1, context);
    const scrollDistance = end.scroll - scroll0;
    if (scrollDistance > 0) onDragScroll();
    const dragMs = dragDuration(area, scrollDistance);
    const ms = presenterPage.ms(dragMs);
    const steps = Array.from({ length: 61 }, (_, i) => {
      const t = i / 60;
      const progress = scrollDistance > 0 ? scrollingProgress(t) : 1 - (1 - t) ** 3;
      return [t, dragState(progress, context)];
    });
    const fadeDelay = dragMs + Math.max(0, fadeOutAfter - options.fadeMs);
    const id = presenterPage.nextId("drag");
    const fadeMs = presenterPage.ms(options.fadeMs);
    const drag = presenterPage.show(
      dragHtml(id, area, steps, ms, presenterPage.ms(fadeDelay), fadeMs, colors, options.cursorSize)
    );
    const scrolling = scrollDistance > 0 ? scrollAlong(
      scroller,
      ms,
      steps.map(([, state]) => state.scroll)
    ) : presenterPage.wait(dragMs);
    const overlay = await drag;
    await cursor.hide();
    await scrolling;
    await cursor.drawAt(end.x, end.y);
    presenterPage.removeAfter(overlay, fadeDelay - dragMs + options.fadeMs + 50);
    return { x: area.x, y: end.top, width: area.width, height: end.y - end.top };
  }
  async function selectBoxes(presenterPage, scroller, selection, onDragScroll, caption, colors) {
    const measured = await measureCaption(presenterPage, caption);
    const bottomDistance = highlightBottomDistance(presenterPage.options.cursorSize);
    const area = await scrollToArea(presenterPage, scroller, selection, captionRoom(measured.size), bottomDistance);
    const holdMs = holdTime(caption);
    const selected = await dragSelect(presenterPage, scroller, area, bottomDistance, onDragScroll, holdMs, colors);
    await showCaption(presenterPage, caption, [selected], colors, holdMs, true, measured);
    return holdMs;
  }
  async function highlight(presenterPage, method, locator, visible, caption, { style = "normal", area = "auto" } = {}) {
    await presenterPage.cursor.show();
    await presenterPage.pauseAtStart();
    const boxes = await boxesOf(visible, area);
    if (!boxes.length) throw new Error(`highlight: no visible element matches ${locator.toString()}`);
    const { options } = presenterPage;
    const colors = style === "error" ? options.error : options.highlight;
    const selection = areaOf(boxes);
    const target = { method, caption, box: selection, cursorSize: options.cursorSize };
    const scroller = await scrollerOf(visible);
    try {
      const run = async (onDragScroll) => {
        const holdMs = await selectBoxes(presenterPage, scroller, selection, onDragScroll, caption, colors);
        await presenterPage.wait(holdMs + 500);
        return `Highlighted ${boxes.length} element(s).`;
      };
      return await (presenterPage.actions ? presenterPage.actions.measure(scroller, target, run) : run(() => {
      }));
    } finally {
      await scroller.dispose().catch(() => {
      });
    }
  }

  // src/presenter-page.ts
  var PresenterPage = class {
    page;
    options;
    cursor = new Cursor(this);
    dialogGuard;
    actions;
    disposed = false;
    #started = false;
    #counter = 0;
    #pending = /* @__PURE__ */ new Map();
    /** The pointer being shown on a page that just opened: a helper waits for it, so it isn't shown twice. */
    #firstPointer;
    constructor(page, options) {
      this.page = page;
      this.options = options;
      this.dialogGuard = new DialogGuard(page);
    }
    get enabled() {
      return this.options.enabled === "auto" ? this.page.video() !== null : this.options.enabled;
    }
    /** Shows the pointer, if enabled: on a page opened from another one, `from` is where it was there. */
    showFirstPointer(from) {
      if (!this.enabled) return;
      this.#firstPointer = from.then((at) => this.cursor.show(at)).catch(() => {
      });
    }
    /** Changes the options. The pointer of a disabled presenter is removed; it comes back on the next helper call. */
    setOptions(options) {
      const wasEnabled = this.enabled;
      this.options = options;
      if (wasEnabled && !this.enabled) void this.cursor.hide();
    }
    /** Drag-selects the text of the page's main heading, then shows the caption. */
    async highlightPageHeading(caption) {
      await this.#firstPointer;
      if (!this.enabled) return "Skipped: the presenter is disabled.";
      await this.cursor.show();
      await this.pauseAtStart();
      const heading = await findPageHeading(this.page);
      if (heading) return await highlight(this, "highlightPageHeading", heading, heading, caption, { area: "text" });
      await this.wait(1500);
      return "No heading found.";
    }
    async highlight(locator, caption, options) {
      await this.#firstPointer;
      const visible = await this.#visibleMatches("highlight", locator);
      if (!this.enabled) return `Highlighted ${await visible.count()} element(s).`;
      return await highlight(this, "highlight", locator, visible, caption, options);
    }
    async click(locator, caption, options) {
      const dialog = validateDialog(options?.dialog);
      return await this.#actOnTarget("click", locator, caption, async (visible) => {
        if (dialog) return await clickWithDialog(this, visible, caption, dialog);
        if (this.enabled) return await this.cursor.click(visible, caption);
        await visible.click();
        return "Clicked.";
      });
    }
    async hover(locator, caption) {
      return await this.#actOnTarget("hover", locator, caption, async (visible) => {
        if (this.enabled) return await this.cursor.hover(visible, caption);
        await visible.hover();
        return "Hovered.";
      });
    }
    async fill(locator, text, caption) {
      return await this.#actOnTarget("fill", locator, caption, async (visible) => {
        if (this.enabled) return await this.cursor.fill(visible, text, caption);
        await visible.fill(text);
        return "Filled.";
      });
    }
    async #actOnTarget(method, locator, caption, action) {
      await this.#firstPointer;
      return await this.withDialogGuard(async () => {
        const visible = await this.#exactlyOne(method, locator);
        const { actions } = this;
        if (!actions) return action(visible);
        const box = await visible.boundingBox().catch(() => null);
        const { cursorSize } = this.options;
        const scroller = await scrollerOf(visible);
        try {
          return await actions.measure(scroller, { method, caption, box, cursorSize }, () => action(visible));
        } finally {
          await scroller.dispose().catch(() => {
          });
        }
      });
    }
    /**
     * Runs `fn` with the page's file choosers and dialogs taken over (see `DialogGuard`), then throws if one opened
     * unexpected. That error is the reason when `fn` fails too, e.g. waiting for what a dismissed dialog would show.
     */
    async withDialogGuard(fn) {
      this.dialogGuard.enter();
      try {
        const result = await fn();
        await this.dialogGuard.settle();
        this.dialogGuard.throwIfUnexpected();
        return result;
      } catch (error) {
        this.dialogGuard.throwIfUnexpected();
        throw error;
      } finally {
        this.dialogGuard.exit();
      }
    }
    /**
     * A pause before the presenter's first move on the page, so viewers take in the page before the pointer starts
     * moving. Without it, the first helper call moves the pointer as soon as the page shows up, which is hard to follow.
     * Later calls return right away.
     *
     * It lives in the presenter rather than as a wait in the scenario because:
     * - It runs once per page, so a tab opened mid-scenario (e.g. by a link) gets its pause too, with no extra wait for
     *   the scenario author to remember.
     * - Helpers skip it with the rest of the visuals when the presenter is disabled (e.g. a test run without a video),
     *   while a `page.waitForTimeout()` in the scenario would slow every run.
     *
     * `startPauseMs` is 1500 ms by default: the scenario often runs right after `video-start`, so this pause is all the
     * still page viewers get. A longer still start (the agent thinking before the scenario) is cut back to 1.5 s by the
     * skill's post-process script.
     */
    async pauseAtStart() {
      if (this.#started) return;
      this.#started = true;
      await this.wait(this.options.startPauseMs);
    }
    /** An id for keyframe and class names, unique on the page while a single presenter draws on it. */
    nextId(kind) {
      return `pw-presenter-${kind}-${++this.#counter}`;
    }
    /** Shows an overlay until it's disposed. */
    show(html) {
      return this.page.screencast.showOverlay(html);
    }
    /** Removes the overlay after `value` ms at the current `speed` (see `ms`); `dispose()` removes it right away. */
    removeAfter(overlay, value) {
      const timer = setTimeout(() => {
        this.#pending.delete(timer);
        void disposeOverlay(overlay);
      }, this.ms(value));
      this.#pending.set(timer, overlay);
    }
    /** A presenter duration at the current `speed`: `value` is the duration at speed 1, ms. */
    ms(value) {
      return value / this.options.speed;
    }
    /** Waits for a presenter duration at the current `speed` (see `ms`). The app's own timing isn't paced this way. */
    wait(value) {
      return this.page.waitForTimeout(this.ms(value));
    }
    viewport() {
      return this.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    }
    /**
     * Height of fixed or sticky headers at the top of the page, which hide content scrolled under them. Goes from the
     * topmost element down and stops at a fixed or sticky one at least half the screen tall: that's an overlay layer
     * (e.g. a modal's backdrop), not a header, and whatever is under it is covered.
     */
    topInset() {
      return this.page.evaluate(() => {
        let bottom = 0;
        for (const el of document.elementsFromPoint(innerWidth / 2, 1)) {
          const { position: position2 } = getComputedStyle(el);
          if (position2 !== "fixed" && position2 !== "sticky") continue;
          const rect = el.getBoundingClientRect();
          if (rect.height >= innerHeight / 2) break;
          bottom = Math.max(bottom, rect.bottom);
        }
        return bottom;
      });
    }
    /** Removes the pointer and any pending overlays. */
    async dispose() {
      this.disposed = true;
      const overlays = [...this.#pending.values()];
      for (const timer of this.#pending.keys()) clearTimeout(timer);
      this.#pending.clear();
      await Promise.all([this.cursor.hide(), ...overlays.map(disposeOverlay)]);
    }
    /**
     * Playwright's actions auto-wait for their element, but `locator.all()` and `locator.count()` return what is there
     * right away. On content that is still loading (e.g. a list after `goto`, a menu after a click) they would find
     * nothing and fail at once, so the helpers first wait for a visible match like Playwright's actions do, up to the
     * page's default timeout. Only visible matches count, so a hidden responsive duplicate matched first doesn't cost a
     * timeout.
     */
    async #visibleMatches(method, locator) {
      const visible = locator.filter({ visible: true });
      try {
        await visible.first().waitFor({ state: "visible" });
      } catch (error) {
        if (this.page.isClosed()) throw error;
        const hidden = await locator.count().catch(() => 0);
        throw new Error(
          `${method}: no visible element matches ${locator.toString()}` + (hidden ? ` (${plural(hidden, "hidden match")})` : ""),
          { cause: error }
        );
      }
      return visible;
    }
    async #exactlyOne(method, locator) {
      const visible = await this.#visibleMatches(method, locator);
      const count = await visible.count();
      if (count !== 1)
        throw new Error(
          `${method}: the locator must match exactly 1 visible element, it matches ${count} (${locator.toString()})`
        );
      return visible;
    }
  };

  // src/scenario.ts
  async function runScenario(body) {
    const passed = [];
    const step = async (title, action, check) => {
      const number = passed.length + 1;
      const run = async (part, fn) => {
        try {
          return await fn();
        } catch (error) {
          const steps = passed.length ? `
Passed steps:
${passed.join("\n")}` : "";
          throw new Error(`Step ${number} (${title}), ${part}: ${getErrorMessage(error)}${steps}`, { cause: error });
        }
      };
      const result = await run("action", action);
      if (check) await run("check", () => check(result));
      passed.push(`${number}. ${title}${typeof result === "string" ? `: ${result}` : ""}`);
      return result;
    };
    await body(step);
    return passed;
  }

  // src/index.ts
  var Presenter = class {
    #context;
    #options;
    /**
     * The open pages, the active one last. Playwright has no notion of an active tab: every page reports itself visible
     * and focused, and `bringToFront` changes nothing observable. So the active tab is emulated as the one opened last
     * or the one the last helper acted on, whichever came later; closing it makes the previous one active again.
     */
    #pages = /* @__PURE__ */ new Map();
    /** Shared across tabs only while a scenario is running. */
    #actions;
    #onPage = (page) => void this.#addPage(page);
    constructor(context, options = {}) {
      this.#context = context;
      this.#options = resolveOptions(DEFAULTS, options);
      context.on("page", this.#onPage);
      for (const page of context.pages()) this.#addPage(page);
    }
    /**
     * Drag-selects the page's main heading, then shows the caption that tells viewers which page they are on. Without
     * `page`, it's the active page: the one opened last or the one the last helper acted on, whichever came later.
     */
    async highlightPageHeading(caption, page = [...this.#pages.keys()].at(-1)) {
      requireHighlightCaption(caption, "highlightPageHeading");
      if (!page) throw new Error("highlightPageHeading: the browser context has no open page");
      return await this.#pageOf(page).highlightPageHeading(caption);
    }
    /** Drags one selection over the area of all visible matches (scrolling along), then shows the caption. */
    async highlight(locator, caption, options) {
      requireHighlightCaption(caption, "highlight");
      return await this.#pageOf(locator.page()).highlight(locator, caption, options);
    }
    /**
     * Clicks with the hand pointer moving there first, and a ripple. With a caption, the pointer rests on the element
     * while the caption is read, then clicks. Needs exactly 1 visible match.
     *
     * `options.dialog` declares the dialog the click opens, and how to answer it. The presenter draws it for viewers
     * (real ones never show in a recording) with the pointer answering it, then answers the real one the same way:
     * - `{ type: 'upload', files }`: the file chooser; the files, as absolute paths, are set on it.
     * - `{ type: 'alert', message }`, `{ type: 'confirm', message, accept }`, `{ type: 'prompt', message, accept, text }`:
     *   the message must match the real one.
     * - `{ type: 'beforeunload', accept }`: leaving a page with unsaved changes; `accept` leaves.
     *
     * It fails when the click opens no such dialog within 5 s, or another one; a JS dialog is dismissed then.
     */
    async click(locator, caption, options) {
      return await this.#pageOf(locator.page()).click(locator, caption, options);
    }
    /** Hovers with the hand pointer moving there first, showing the caption, if any. Needs exactly 1 visible match. */
    async hover(locator, caption) {
      return await this.#pageOf(locator.page()).hover(locator, caption);
    }
    /**
     * Clicks (showing the caption, if any), clears, then types the text key by key, so viewers watch it being typed.
     * Disabled, it's a plain instant `fill()`. Needs exactly 1 visible match.
     */
    async fill(locator, text, caption) {
      return await this.#pageOf(locator.page()).fill(locator, text, caption);
    }
    /**
     * Runs a scenario as numbered steps: `step(title, action, check?)` runs the action, then the check that waits for
     * what the step should show, and returns what the action returned; the check gets it too. After all checks pass, returns the
     * steps, active viewport and measured actions. A failed step reports its number, title, failed action or check
     * and the steps that passed before it. Only one scenario can run at a time on a presenter.
     *
     * File choosers and dialogs of all pages are taken over while it runs, so they don't stop playwright-cli's
     * `run-code` midway: one that no click declares (`click(locator, caption, { dialog })`) fails the step, and a
     * dialog is dismissed.
     */
    async scenario(body) {
      if (this.#actions) throw new Error("A scenario is already running on this presenter");
      const actions = new ActionsLog();
      this.#actions = actions;
      for (const presenterPage of this.#pages.values()) {
        presenterPage.actions = actions;
        presenterPage.dialogGuard.enter();
      }
      try {
        const steps = await runScenario(async (step) => {
          await this.#throwOnModals(
            () => body(
              (title, action, check) => step(
                title,
                () => this.#throwOnModals(action),
                check && ((result) => this.#throwOnModals(() => check(result)))
              )
            )
          );
        });
        const viewport = [...this.#pages.keys()].at(-1)?.viewportSize() ?? null;
        return { steps, viewport, actions: actions.entries };
      } finally {
        this.#actions = void 0;
        for (const presenterPage of this.#pages.values()) {
          presenterPage.actions = void 0;
          presenterPage.dialogGuard.exit();
        }
        await actions.dispose();
      }
    }
    /**
     * Changes options after creation. When using playwright-cli, it's the only way to set them: `run-code --filename`
     * can't pass arguments to the bundle.
     */
    setOptions(options) {
      this.#options = resolveOptions(this.#options, options);
      for (const presenterPage of this.#pages.values()) presenterPage.setOptions(this.#options);
    }
    /** Returns the current options with defaults applied. */
    getOptions() {
      return this.#options;
    }
    /** Removes the pointers and any pending overlays, and stops following new pages. */
    async dispose() {
      this.#context.off("page", this.#onPage);
      await Promise.all([...this.#pages.values()].map((presenterPage) => presenterPage.dispose()));
    }
    #addPage(page) {
      const presenterPage = new PresenterPage(page, this.#options);
      this.#pages.set(page, presenterPage);
      if (this.#actions) {
        presenterPage.actions = this.#actions;
        presenterPage.dialogGuard.enter();
      }
      page.once("close", () => {
        this.#pages.delete(page);
        void presenterPage.dispose();
      });
      presenterPage.showFirstPointer(this.#pointerOnOpener(page));
      return presenterPage;
    }
    /** Runs `fn`, then throws if a file chooser or dialog opened unexpected on a page; that's the reason if `fn` fails. */
    async #throwOnModals(fn) {
      const throwIfUnexpected = () => {
        for (const presenterPage of this.#pages.values()) presenterPage.dialogGuard.throwIfUnexpected();
      };
      try {
        const result = await fn();
        await Promise.all([...this.#pages.values()].map((presenterPage) => presenterPage.dialogGuard.settle()));
        throwIfUnexpected();
        return result;
      } catch (error) {
        throwIfUnexpected();
        throw error;
      }
    }
    /** The pointer of a page opened from another one continues from where it was there, e.g. on the clicked link. */
    async #pointerOnOpener(page) {
      const opener = await page.opener();
      return opener ? this.#pages.get(opener)?.cursor.position : void 0;
    }
    /** Returns the page's presenter page and makes the page the active one. */
    #pageOf(page) {
      const presenterPage = this.#pages.get(page);
      if (!presenterPage) return this.#addPage(page);
      this.#pages.delete(page);
      this.#pages.set(page, presenterPage);
      return presenterPage;
    }
  };
  function requireHighlightCaption(caption, method) {
    if (typeof caption !== "string" || !caption.trim()) {
      throw new TypeError(`${method}: a non-blank caption is required`);
    }
  }
  return __toCommonJS(index_exports);
})();
await page.presenter?.dispose().catch(() => {});
const context = page.context();
const presenter = new __presenter.Presenter(context, { enabled: true });
const attach = (p) => { p.presenter = presenter; };
for (const p of context.pages()) attach(p);
context.on('page', attach);
const dispose = presenter.dispose.bind(presenter);
presenter.dispose = async () => { context.off('page', attach); await dispose(); };
return "Installed page.presenter: highlightPageHeading(caption, page), highlight(locator, caption, { style, area }), click(locator, caption, { dialog }), hover(locator, caption), fill(locator, text, caption), scenario(async (step) => { await step(title, action, check) }), setOptions(options), getOptions().";
}
