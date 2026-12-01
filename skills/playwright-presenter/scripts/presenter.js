/** playwright-presenter v0.1.0 (MIT). */
async (page) => {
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
    createPresenter: () => createPresenter
  });

  // src/utils.ts
  var plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("h") ? "es" : "s"}`;
  function escapeHtml(text) {
    return text.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] ?? c);
  }

  // src/caption.ts
  var CAPTION_ROOM = 72;
  var CAPTION_HEIGHT = 44;
  function holdTime(caption) {
    return caption ? Math.min(6500, Math.max(2800, 1500 + 70 * caption.length)) : 1800;
  }
  function captionPlacement(captionLength, boxes, { width, height }, inset) {
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    const left = Math.min(...boxes.map((b) => b.x));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const maxWidth = Math.min(640, width - 32);
    const w = Math.min(maxWidth, captionLength * 11 + 32);
    const h = CAPTION_HEIGHT;
    const gap = 12;
    const clampX = (x) => Math.max(16, Math.min(x, width - w - 16));
    const clampY = (y) => Math.max(inset + 8, Math.min(y, height - h - 8));
    const fitsX = (x) => x >= 16 && x + w <= width - 16;
    const inside = {
      x: (left + right - w) / 2,
      y: (top + bottom - h) / 2,
      fits: bottom - top >= 4 * h && right - left >= w + 96,
      where: "inside"
    };
    const above = { x: clampX(left), y: top - gap - h, fits: top - gap - h >= inset + 8, where: "above" };
    const others = [
      { x: right + gap, y: clampY(top), fits: fitsX(right + gap), where: "right" },
      { x: clampX(left), y: bottom + gap, fits: bottom + gap + h <= height - 8, where: "below" },
      { x: left - gap - w, y: clampY(top), fits: fitsX(left - gap - w), where: "left" }
    ];
    const fallback = { x: (width - w) / 2, y: height - h - 24, fits: true, where: "bottom" };
    const spot = above.fits ? above : inside.fits ? inside : others.find((c) => c.fits) ?? fallback;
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
  function captionHtml(caption, spot, palette, font, riseClass) {
    const style = `position:absolute; padding:8px 16px; font:600 20px/28px ${font}; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.3); max-width:${spot.maxWidth}px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; background:${palette.caption}; color:#111827;`;
    return `<div class="${riseClass}" style="${style} left:${spot.x}px; top:${spot.y}px">${escapeHtml(caption)}</div>`;
  }
  async function captionFont(state) {
    const site = await state.page.evaluate(() => getComputedStyle(document.body).fontFamily).then((font) => font ? `${font.replace(/"/g, "'")}, ` : "").catch(() => "");
    return site + state.options.font;
  }
  async function showCaption(state, caption, boxes, colors, ms) {
    const spot = captionPlacement(caption.length, boxes, await state.viewport(), await state.topInset());
    const font = await captionFont(state);
    const id = state.nextId("fade");
    const html = captionHtml(caption, spot, colors, font, `${id}-rise`);
    const overlay = await state.show(fadedHtml(id, html, ms, state.options.fadeMs));
    state.removeAfter(overlay, ms);
  }

  // src/pause-at-start.ts
  async function pauseAtStart(state) {
    if (state.started) return;
    state.started = true;
    await state.wait(state.options.startPauseMs);
  }

  // src/scrolling.ts
  var END_GAP = 72;
  var SCROLL_MARGIN = 16;
  var POINTER_MARGIN = 48;
  function scrollDeltaForArea(area, height, inset, captionRoom) {
    if (area.y >= inset && area.y + area.height <= height - END_GAP) return 0;
    if (area.height > height - inset - captionRoom - END_GAP) return area.y - inset - SCROLL_MARGIN;
    if (area.y + area.height > height - END_GAP) return area.y + area.height - height + END_GAP;
    return area.y - inset - captionRoom;
  }
  function scrollDeltaForBox(box, height, inset) {
    if (box.y >= inset && box.y + box.height <= height) return 0;
    if (box.height > height - inset - CAPTION_ROOM - POINTER_MARGIN) return box.y + box.height / 2 - (inset + height) / 2;
    if (box.y + box.height > height) return box.y + box.height - height + POINTER_MARGIN;
    return box.y - inset - CAPTION_ROOM;
  }
  function scrollAlongInPage(args) {
    const { scroll0, maxScroll, ms, areaY, areaHeight, height, endGap } = args;
    return new Promise((resolve) => {
      const start = performance.now();
      const frame = (now) => {
        const t = Math.max(0, Math.min(1, (now - start) / ms));
        const yInPage = scroll0 + areaY + areaHeight * (1 - (1 - t) ** 3);
        const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - height + endGap));
        window.scrollTo({ top: scroll, behavior: "instant" });
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  var getScrollY = (state) => state.page.evaluate(() => window.scrollY);
  async function smoothScrollBy(state, delta) {
    const before = await getScrollY(state);
    await state.page.evaluate((d) => {
      window.scrollBy({ top: d, behavior: "smooth" });
    }, delta);
    await state.wait(900);
    return await getScrollY(state) - before;
  }
  function positionFixedInPage(elements) {
    return elements.length > 0 && elements.every((el) => {
      for (let a = el; a; a = a.parentElement)
        if (getComputedStyle(a).position === "fixed") return true;
      return false;
    });
  }
  async function isPositionFixed(locator) {
    return await locator.evaluateAll(positionFixedInPage);
  }
  async function scrollTo(state, locator, method) {
    if (await isPositionFixed(locator)) return;
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${method}: ${locator.toString()} has no bounding box`);
    const delta = scrollDeltaForBox(box, (await state.viewport()).height, await state.topInset());
    if (delta) await smoothScrollBy(state, delta);
  }
  async function scrollToArea(state, area, captionRoom, positionFixed) {
    if (positionFixed) return area;
    const delta = scrollDeltaForArea(area, (await state.viewport()).height, await state.topInset(), captionRoom);
    if (!delta) return area;
    const scrolled = await smoothScrollBy(state, delta);
    return { ...area, y: area.y - scrolled };
  }

  // src/state.ts
  async function disposeOverlay(overlay) {
    if (overlay) await overlay.dispose().catch(() => {
    });
  }
  function topInsetInPage() {
    let bottom = 0;
    for (const el of document.elementsFromPoint(innerWidth / 2, 1)) {
      const { position } = getComputedStyle(el);
      if (position !== "fixed" && position !== "sticky") continue;
      const rect = el.getBoundingClientRect();
      if (rect.height >= innerHeight / 2) break;
      bottom = Math.max(bottom, rect.bottom);
    }
    return bottom;
  }
  function createPresenterState(page, options) {
    const instance = Math.random().toString(36).slice(2, 8);
    let counter = 0;
    const pending = /* @__PURE__ */ new Map();
    const state = {
      page,
      options,
      cursor: { x: 0, y: 0, overlay: null },
      started: false,
      disposed: false,
      nextId: (kind) => `pw-presenter-${instance}-${kind}-${++counter}`,
      // Overlays are shown without `duration` and removed by us: with a duration, `showOverlay` only returns after it ends.
      show: (html) => page.screencast.showOverlay(html),
      removeAfter(overlay, ms) {
        const timer = setTimeout(() => {
          pending.delete(timer);
          void disposeOverlay(overlay);
        }, ms);
        pending.set(timer, overlay);
      },
      wait: (ms) => page.waitForTimeout(ms),
      viewport: () => page.evaluate(() => ({ width: innerWidth, height: innerHeight })),
      topInset: () => page.evaluate(topInsetInPage),
      async dispose() {
        state.disposed = true;
        const overlays = [...pending.values(), state.cursor.overlay];
        for (const timer of pending.keys()) clearTimeout(timer);
        pending.clear();
        state.cursor.overlay = null;
        await Promise.all(overlays.map(disposeOverlay));
      }
    };
    return state;
  }

  // src/pointer.ts
  var HAND_HOTSPOT = [12, 3];
  var HAND_SVG = '<svg style="position:static; width:30px; height:30px; overflow:visible" viewBox="0 0 24 24" fill="white" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4a1.5 1.5 0 0 1 3 0v6.3a1.5 1.5 0 0 1 3 .2a1.5 1.5 0 0 1 3 .3a1.5 1.5 0 0 1 3 .5V16c0 3.5-2.5 6-6 6h-2.2c-1.9 0-3.2-.7-4.4-1.9L3.9 16.1a1.4 1.4 0 0 1 2-2L8.5 16.5Z"/><path d="M11.5 10.3V13M14.5 10.5V13M17.5 10.8V13"/></svg>';
  function cursorHtml(x, y, animation = "") {
    return `<div style="position:absolute; left:${x - HAND_HOTSPOT[0]}px; top:${y - HAND_HOTSPOT[1]}px; ${animation}">${HAND_SVG}</div>`;
  }
  function moveHtml(id, from, to, ms) {
    return `<style>@keyframes ${id} { from { transform: translate(${from.x - to.x}px, ${from.y - to.y}px); } to { transform: none; } }</style>` + cursorHtml(to.x, to.y, `animation: ${id} ${ms}ms cubic-bezier(.5, 0, .3, 1) both;`);
  }
  function rippleHtml(id, x, y, color) {
    return `<style>@keyframes ${id} { from { transform: scale(.2); opacity: .9; } to { transform: scale(1); opacity: 0; } }</style><div style="position:absolute; left:${x - 28}px; top:${y - 28}px; width:56px; height:56px; border-radius:50%; background:${color}; animation:${id} 800ms ease-out both"></div>`;
  }
  async function showPointer(state, at) {
    const { cursor } = state;
    if (cursor.overlay || state.disposed) return;
    const { width, height } = await state.viewport();
    if (at) Object.assign(cursor, { x: Math.min(Math.max(at.x, 0), width), y: Math.min(Math.max(at.y, 0), height) });
    else Object.assign(cursor, { x: width / 2, y: height / 2 });
    cursor.overlay = await state.show(cursorHtml(cursor.x, cursor.y));
  }
  async function moveTo(state, x, y) {
    const { cursor, options } = state;
    await showPointer(state);
    const moving = await state.show(moveHtml(state.nextId("move"), cursor, { x, y }, options.moveMs));
    await disposeOverlay(cursor.overlay);
    await state.wait(options.moveMs);
    cursor.overlay = await state.show(cursorHtml(x, y));
    await disposeOverlay(moving);
    Object.assign(cursor, { x, y });
  }
  async function pointAt(state, visible, method, caption) {
    await scrollTo(state, visible, method);
    const box = await visible.boundingBox();
    if (!box) throw new Error(`${method}: ${visible.toString()} has no bounding box`);
    await moveTo(state, box.x + box.width / 2, box.y + box.height / 2);
    await state.wait(300);
    if (!caption) return;
    const holdMs = holdTime(caption);
    await showCaption(state, caption, [box], state.options.highlight, holdMs);
    await state.wait(holdMs);
  }
  async function click(state, visible, caption) {
    const { cursor, options } = state;
    await showPointer(state);
    await pauseAtStart(state);
    await pointAt(state, visible, "click", caption);
    const ripple = await state.show(
      rippleHtml(state.nextId("ripple"), cursor.x, cursor.y, options.ripple ?? options.highlight.caption)
    );
    state.removeAfter(ripple, 850);
    await state.wait(200);
    await visible.click();
    await state.wait(900);
    return "Clicked.";
  }
  async function hover(state, visible, caption) {
    await showPointer(state);
    await pauseAtStart(state);
    await pointAt(state, visible, "hover", caption);
    await visible.hover();
    await state.wait(900);
    return "Hovered.";
  }
  async function fill(state, visible, text, caption) {
    await click(state, visible, caption);
    await visible.fill("");
    await visible.pressSequentially(text, { delay: 100 });
    await state.wait(900);
    return "Filled.";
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
  function dragDuration(area) {
    return Math.round(Math.min(1800, Math.max(700, 500 + Math.hypot(area.width, area.height))));
  }
  function dragState(t, { area, scroll0, maxScroll, height, inset }) {
    const eased = 1 - (1 - t) ** 3;
    const yInPage = scroll0 + area.y + area.height * eased;
    const scroll = Math.min(maxScroll, Math.max(scroll0, yInPage - height + END_GAP));
    const y = yInPage - scroll;
    const top = Math.max(area.y - (scroll - scroll0), inset);
    return { x: area.x + area.width * eased, y, top, scroll };
  }
  function dragHtml(id, area, steps, ms, fadeDelay, fadeMs, palette) {
    const last = steps.at(-1);
    if (!last) throw new Error("dragHtml needs at least one animation step");
    const end = last[1];
    const frames = (css) => steps.map(([t, st]) => `${(t * 100).toFixed(2)}% { ${css(st)} }`).join(" ");
    return `<style>@keyframes ${id}-rect { ${frames((st) => `top:${st.top}px; width:${st.x - area.x}px; height:${Math.max(0, st.y - st.top)}px;`)} }@keyframes ${id}-hand { ${frames((st) => `transform:translate(${st.x - end.x}px, ${st.y - end.y}px);`)} }@keyframes ${id}-out { to { opacity: 0; } }</style><div style="position:absolute; left:${area.x}px; background:${palette.fill}; border-radius:4px; animation:${id}-rect ${ms}ms linear both, ${id}-out ${fadeMs}ms ${fadeDelay}ms both"></div>` + cursorHtml(end.x, end.y, `animation:${id}-hand ${ms}ms linear both;`);
  }
  function visibleArea(el) {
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
    const style = getComputedStyle(el);
    const drawn = /^(input|textarea|select|button|img|svg|video|canvas|iframe)$/i.test(el.tagName);
    const background = style.backgroundImage !== "none" || !transparent(style.backgroundColor) && style.backgroundColor !== behind();
    const border = ["Top", "Right", "Bottom", "Left"].some(
      (side) => parseFloat(style[`border${side}Width`]) > 0 && !["none", "hidden"].includes(style[`border${side}Style`]) && !transparent(style[`border${side}Color`])
    );
    const outline = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
    if (drawn || background || border || outline || style.boxShadow !== "none") return elementBox;
    const range = document.createRange();
    range.selectNodeContents(el);
    return toBox(range.getBoundingClientRect()) ?? elementBox;
  }
  async function boxesOf(visible, box) {
    const elements = await visible.all();
    const whole = box || elements.length > 1;
    const boxes = [];
    for (const el of elements) {
      const elBox = whole ? await el.boundingBox() : await el.evaluate(visibleArea).catch(() => el.boundingBox());
      if (elBox) boxes.push(elBox);
    }
    return boxes;
  }
  async function dragSelect(state, area, fadeOutAfter, colors, positionFixed) {
    const { cursor, options, page } = state;
    await moveTo(state, area.x, area.y);
    await state.wait(150);
    const { height } = await state.viewport();
    const inset = await state.topInset();
    const { scroll0, maxScroll } = await page.evaluate((positionFixed2) => {
      const scroll02 = window.scrollY;
      return { scroll0: scroll02, maxScroll: positionFixed2 ? scroll02 : document.documentElement.scrollHeight - innerHeight };
    }, positionFixed);
    const ms = dragDuration(area);
    const context = { area, scroll0, maxScroll, height, inset };
    const steps = Array.from({ length: 61 }, (_, i) => [i / 60, dragState(i / 60, context)]);
    const end = dragState(1, context);
    const fadeDelay = ms + Math.max(0, fadeOutAfter - options.fadeMs);
    const drag = state.show(dragHtml(state.nextId("drag"), area, steps, ms, fadeDelay, options.fadeMs, colors));
    const scrolling = end.scroll > scroll0 ? page.evaluate(scrollAlongInPage, {
      scroll0,
      maxScroll,
      ms,
      areaY: area.y,
      areaHeight: area.height,
      height,
      endGap: END_GAP
    }) : state.wait(ms);
    const overlay = await drag;
    await disposeOverlay(cursor.overlay);
    await scrolling;
    cursor.overlay = await state.show(cursorHtml(end.x, end.y));
    Object.assign(cursor, { x: end.x, y: end.y });
    state.removeAfter(overlay, fadeDelay - ms + options.fadeMs + 50);
    return { x: area.x, y: end.top, width: area.width, height: end.y - end.top };
  }
  async function selectBoxes(state, boxes, caption, colors, positionFixed) {
    const area = await scrollToArea(state, areaOf(boxes), caption ? CAPTION_ROOM : 0, positionFixed);
    const holdMs = holdTime(caption);
    const selected = await dragSelect(state, area, holdMs, colors, positionFixed);
    if (caption) await showCaption(state, caption, [selected], colors, holdMs);
    return holdMs;
  }
  async function highlight(state, locator, visible, caption, { style = "normal", box = false } = {}) {
    await showPointer(state);
    await pauseAtStart(state);
    const boxes = await boxesOf(visible, box);
    if (!boxes.length) throw new Error(`highlight: no visible element matches ${locator.toString()}`);
    const { options } = state;
    const colors = style === "error" ? options.error : options.highlight;
    const holdMs = await selectBoxes(state, boxes, caption, colors, await isPositionFixed(visible));
    await state.wait(holdMs + 500);
    return `Highlighted ${boxes.length} element(s).`;
  }

  // src/options.ts
  var DEFAULT_FONT = "system-ui, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";
  var DEFAULTS = {
    highlight: { caption: "#facc15", fill: "rgba(250, 204, 21, .38)" },
    error: { caption: "#f87171", fill: "rgba(248, 113, 113, .38)" },
    ripple: void 0,
    font: DEFAULT_FONT,
    moveMs: 800,
    fadeMs: 450,
    timeout: 2e4,
    startPauseMs: 500,
    enabled: "auto"
  };
  function resolveOptions(base, options) {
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

  // src/page-heading.ts
  function mainHeadingInPage() {
    const covered = (el2, rect2) => {
      const x = rect2.x + rect2.width / 2;
      const y = rect2.y + rect2.height / 2;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return !!hit && !el2.contains(hit);
    };
    const visible = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')].map((el2) => {
      const range = document.createRange();
      range.selectNodeContents(el2);
      const level = Number(el2.getAttribute("aria-level") ?? el2.tagName.slice(1)) || 2;
      return { el: el2, level, rect: range.getBoundingClientRect(), text: el2.textContent.trim() };
    }).filter(({ el: el2, rect: rect2, text }) => text && rect2.width > 0 && rect2.height > 0 && !covered(el2, rect2)).sort((a, b) => a.level - b.level || a.rect.top - b.rect.top);
    const heading = visible[0];
    if (!heading) return null;
    const { el, rect } = heading;
    let positionFixed = false;
    for (let a = el; a && !positionFixed; a = a.parentElement)
      positionFixed = getComputedStyle(a).position === "fixed";
    return { box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, positionFixed };
  }
  async function highlightPageHeading(state, caption) {
    await showPointer(state);
    await pauseAtStart(state);
    const heading = await state.page.evaluate(mainHeadingInPage);
    if (!heading) {
      await state.wait(1500);
      return "No heading found.";
    }
    const holdMs = await selectBoxes(state, [heading.box], caption, state.options.highlight, heading.positionFixed);
    await state.wait(holdMs + 300);
    return "Shown.";
  }

  // src/tabs-tracker.ts
  function createTabsTracker() {
    const recent = [];
    const forget = (page) => {
      const i = recent.indexOf(page);
      if (i >= 0) recent.splice(i, 1);
    };
    return {
      getActive: () => recent.at(-1),
      activate(page) {
        forget(page);
        recent.push(page);
      },
      forget
    };
  }

  // src/index.ts
  async function visibleMatches(state, method, locator) {
    const { timeout } = state.options;
    const visible = locator.filter({ visible: true });
    try {
      await visible.first().waitFor({ state: "visible", timeout });
    } catch (error) {
      if (state.page.isClosed()) throw error;
      const hidden = await locator.count().catch(() => 0);
      throw new Error(
        `${method}: no visible element matches ${locator.toString()} after ${timeout / 1e3}s` + (hidden ? ` (${plural(hidden, "hidden match")})` : ""),
        { cause: error }
      );
    }
    return visible;
  }
  async function exactlyOne(state, method, locator) {
    const visible = await visibleMatches(state, method, locator);
    const count = await visible.count();
    if (count !== 1)
      throw new Error(
        `${method}: the locator must match exactly 1 visible element, it matches ${count} (${locator.toString()})`
      );
    return visible;
  }
  function isEnabled({ options, page }) {
    return options.enabled === "auto" ? page.video() !== null : options.enabled;
  }
  async function createPresenter(context, options = {}) {
    let resolved = resolveOptions(DEFAULTS, options);
    const states = /* @__PURE__ */ new Map();
    const pointers = /* @__PURE__ */ new Map();
    const tabs = createTabsTracker();
    const addPage = (page) => {
      const state = createPresenterState(page, resolved);
      states.set(page, state);
      tabs.activate(page);
      page.once("close", () => {
        states.delete(page);
        pointers.delete(page);
        tabs.forget(page);
        void state.dispose();
      });
      if (isEnabled(state))
        pointers.set(
          page,
          showPointerFromOpener(state).catch(() => {
          })
        );
      return state;
    };
    const showPointerFromOpener = async (state) => {
      const opener = await state.page.opener();
      const from = opener && states.get(opener)?.cursor;
      await showPointer(state, from?.overlay ? { x: from.x, y: from.y } : void 0);
    };
    const stateOf = async (page) => {
      const state = states.get(page) ?? addPage(page);
      tabs.activate(page);
      await pointers.get(page);
      return state;
    };
    const onPage = (page) => void addPage(page);
    context.on("page", onPage);
    const presenter = {
      async highlightPageHeading(caption, page = tabs.getActive()) {
        if (!page) throw new Error("highlightPageHeading: the browser context has no open page");
        const state = await stateOf(page);
        if (!isEnabled(state)) return "Skipped: the presenter is disabled.";
        return await highlightPageHeading(state, caption);
      },
      async highlight(locator, caption, options2) {
        const state = await stateOf(locator.page());
        const visible = await visibleMatches(state, "highlight", locator);
        if (!isEnabled(state)) return `Highlighted ${await visible.count()} element(s).`;
        return await highlight(state, locator, visible, caption, options2);
      },
      async click(locator, caption) {
        const state = await stateOf(locator.page());
        const visible = await exactlyOne(state, "click", locator);
        if (isEnabled(state)) return await click(state, visible, caption);
        await visible.click();
        return "Clicked.";
      },
      async hover(locator, caption) {
        const state = await stateOf(locator.page());
        const visible = await exactlyOne(state, "hover", locator);
        if (isEnabled(state)) return await hover(state, visible, caption);
        await visible.hover();
        return "Hovered.";
      },
      async fill(locator, text, caption) {
        const state = await stateOf(locator.page());
        const visible = await exactlyOne(state, "fill", locator);
        if (isEnabled(state)) return await fill(state, visible, text, caption);
        await visible.fill(text);
        return "Filled.";
      },
      configure(options2) {
        const wereEnabled = new Map([...states.values()].map((state) => [state, isEnabled(state)]));
        resolved = resolveOptions(resolved, options2);
        for (const [state, wasEnabled] of wereEnabled) {
          state.options = resolved;
          if (wasEnabled && !isEnabled(state)) {
            const overlay = state.cursor.overlay;
            state.cursor.overlay = null;
            void disposeOverlay(overlay);
          }
        }
      },
      async dispose() {
        context.off("page", onPage);
        await Promise.all([...states.values()].map((state) => state.dispose()));
      }
    };
    for (const page of context.pages()) addPage(page);
    await Promise.all(pointers.values());
    return presenter;
  }
  return __toCommonJS(index_exports);
})();
await page.presenter?.dispose().catch(() => {});
const context = page.context();
const presenter = await __presenter.createPresenter(context, { enabled: true });
const attach = (p) => { p.presenter = presenter; };
for (const p of context.pages()) attach(p);
context.on('page', attach);
const dispose = presenter.dispose;
presenter.dispose = async () => { context.off('page', attach); await dispose(); };
return "Installed page.presenter: highlightPageHeading(caption, page), highlight(locator, caption, { style, box }), click(locator, caption), hover(locator, caption), fill(locator, text, caption), configure(options).";
}
