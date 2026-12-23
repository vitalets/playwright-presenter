/**
 * Optimize viewport dimensions and combine consecutive scrolls based on rehearsal measurements.
 *
 *   node viewport.mjs start --fixed-width 640
 *   node viewport.mjs optimize --fixed-width 640 < rehearsal.json
 *
 * Pass the original preferences to both commands. See references/viewport.md for the rehearsal input.
 * Use --increase-width 5% or --increase-width 10% to try reflow at a percentage above the original free width.
 */

import { json } from 'node:stream/consumers';
import { parseArgs } from 'node:util';

/**
 * Read the CSS viewport and ordered actions from one completed rehearsal. Validate the target areas,
 * container bounds and scroll measurements used by both viewport sizing and scroll planning.
 */
async function readRehearsal() {
  if (process.stdin.isTTY) throw new Error('Pipe the rehearsal viewport and actions into the script');
  const { viewport, actions } = await json(process.stdin);
  if (![viewport?.width, viewport?.height].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error('Expected a positive CSS viewport from page.viewportSize()');
  if (!Array.isArray(actions) || !actions.length) throw new Error('Expected a nonempty array of measured actions');
  for (const { container, area, scrollY } of actions) {
    for (const box of [container, area]) {
      if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width < 0 || box.height < 0)
        throw new Error('Each action needs container and area rectangles');
    }
    if (
      !Number.isInteger(container.id) ||
      !['viewport', 'element', 'frame', 'fixed'].includes(container.kind) ||
      ![
        container.scrollLeft,
        container.scrollTop,
        container.scrollHeight,
        container.maxScrollTop,
        container.insetTop,
        container.insetLeft,
        scrollY,
      ].every(Number.isFinite)
    )
      throw new Error('Missing container identity or scroll measurements');
  }
  return { viewport, actions };
}

/** Presets in their default orientation, with width:height ratios in starting preference order. */
const presets = {
  mobile: { width: 390, height: 694, ratios: [9 / 16, 9 / 19.5, 2 / 3], growth: 1.25 },
  tablet: { width: 768, height: 576, ratios: [4 / 3, 1], growth: 1.5 },
  desktop: { width: 1280, height: 720, ratios: [16 / 9, 16 / 10, 3 / 2, 4 / 3], growth: 1.5 },
};

/** Round upward so the measured target still fits. */
function even(value) {
  return 2 * Math.ceil(value / 2);
}

/** Ignore division noise at exact even dimensions, e.g. 455 / (19.5 / 9) = 210.00000000000003. */
function derived(value) {
  return even(value - value * Number.EPSILON);
}

/** Parse caller-supplied CSS dimensions without rounding them. */
function dimension(value, name) {
  if (value === undefined) return;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
    throw new Error(`--${name} must be a positive integer`);
  return Number(value);
}

/** Accept decimal components such as 9:19.5. */
function parseRatio(value) {
  if (value === undefined) return;
  const [w, h] = value.split(':').map(Number);
  const ratio = w / h;
  if (!/^\d+(\.\d+)?:\d+(\.\d+)?$/.test(value) || !Number.isFinite(ratio) || ratio <= 0)
    throw new Error('Expected a positive --fixed-ratio W:H');
  return ratio;
}

/** Rotate the preset without reclassifying it by its new width. */
function orient(preset, orientation) {
  const { width, height, ratios } = preset;
  if (!orientation || (orientation === 'vertical') === width < height) return preset;
  return { ...preset, width: height, height: width, ratios: ratios.map((r) => 1 / r) };
}

/** Pick the class before applying fixed dimensions. Equal height distances favor the wider preset. */
function choosePreset(name, width, height, ratio, orientation) {
  if (name !== undefined) {
    if (!Object.hasOwn(presets, name)) throw new Error('Expected --preset mobile, tablet or desktop');
    return presets[name];
  }
  if (width) return width < 600 ? presets.mobile : width < 1024 ? presets.tablet : presets.desktop;
  if (height) {
    const distance = (p) => Math.abs(p.height - height);
    return Object.values(presets)
      .map((p) => orient(p, orientation))
      .sort((a, b) => distance(a) - distance(b) || b.width - a.width)[0];
  }
  if (ratio && ratio <= 1) return ratio < 3 / 4 ? presets.mobile : presets.tablet;
  return presets.desktop;
}

/** Resolve constraints once so all candidates use the same starting size, growth limit and ratios. */
function resolve(options) {
  const w = dimension(options['fixed-width'], 'fixed-width');
  const h = dimension(options['fixed-height'], 'fixed-height');
  const ratio = parseRatio(options['fixed-ratio']);
  const orientation = options.orientation;
  if (orientation !== undefined && !['horizontal', 'vertical'].includes(orientation))
    throw new Error('Expected --orientation horizontal or vertical');
  if (w && h && ratio && w / h !== ratio) throw new Error('Dimensions conflict with --fixed-ratio');
  const shape = ratio ?? (w && h ? w / h : undefined);
  if ((orientation === 'horizontal' && shape < 1) || (orientation === 'vertical' && shape > 1))
    throw new Error('Dimensions or ratio conflict with --orientation');

  const preset = orient(choosePreset(options.preset, w, h, ratio, orientation), orientation);
  const vertical = shape && shape !== 1 ? shape < 1 : preset.width < preset.height;
  let width = w ?? preset.width;
  let height = h ?? preset.height;
  if (ratio === 1 && (w || h)) {
    width = height = w ?? h;
  } else if (h && !w) {
    if (ratio) width = derived(h * ratio);
    else if (vertical && width > h) width = Math.max(1, 2 * Math.floor(h / 2));
    else if (!vertical && width < h) width = even(h);
  } else if (!h && (ratio || w)) {
    height = derived(width / (ratio ?? preset.ratios[0]));
  }

  return {
    start: { width, height },
    vertical,
    ratio,
    ratios: preset.ratios,
    maxHeight: height * preset.growth,
    fixedWidth: !!w || !!(ratio && h),
    fixedHeight: !!h || !!(ratio && w),
  };
}

/** Keep the starting height for inner scrollers and account for the cursor extending beyond their right edge. */
function viewportExtent({ container, area }, start) {
  const x = container.x - container.insetLeft;
  const y = container.y - container.insetTop;
  const maxX = x + area.x + area.width;
  const maxY = y + area.y + area.height;
  if (container.kind === 'viewport' || container.kind === 'fixed') return { maxX, maxY };
  return {
    maxX: Math.max(container.x + container.width, maxX - container.scrollLeft),
    maxY: Math.max(container.y + container.height, start.height),
  };
}

/** Scale a ratio-only request up together, rounding the companion dimension to the nearest even pixel. */
function scale({ start, ratio, maxHeight }, actions) {
  let width = start.width;
  let height = start.height;
  for (const { maxX, maxY } of actions) {
    if (even(maxY) <= maxHeight) height = Math.max(height, even(maxY));
    if (even(maxX) / ratio <= maxHeight) width = Math.max(width, even(maxX));
  }
  if (width === start.width && height === start.height) return start;
  if (width / ratio > height) height = Math.max(height, 2 * Math.round(width / ratio / 2));
  else width = Math.max(width, 2 * Math.round((height * ratio) / 2));
  return height <= maxHeight ? { width, height } : start;
}

/** Fit nearby actions and keep at least the starting height when distant actions still need scrolling. */
function fitHeight({ start, vertical, maxHeight, ratios }, actions, width) {
  const limit = vertical ? maxHeight : Math.min(width, maxHeight);
  let required = derived(width / Math.max(...ratios));
  let distant = false;
  for (const { maxY } of actions) {
    if (even(maxY) > limit) distant = true;
    else required = Math.max(required, maxY);
  }
  if (distant && required <= start.height) return start.height;
  const standard = Math.min(...ratios.map((r) => derived(width / r)).filter((h) => h >= required && h <= limit));
  return standard * 100 <= required * 115 ? standard : even(required);
}

/** Prefer the smallest widening that clears the cursor. Explicit widening also allows testing layout reflow. */
function recommend(settings, actions, increaseWidth) {
  const { start, fixedWidth, fixedHeight, ratio, vertical, maxHeight } = settings;
  if (increaseWidth !== undefined && (fixedWidth || ratio || !['5%', '10%'].includes(increaseWidth)))
    throw new Error('--increase-width requires 5% or 10% and a free width without a fixed ratio');
  if (fixedHeight && fixedWidth) return start;
  if (ratio) return scale(settings, actions);

  let width = start.width;
  if (!fixedWidth) {
    const required = Math.max(...actions.map((a) => a.maxX));
    const limit = vertical ? (fixedHeight ? start.height : maxHeight) : Infinity;
    for (const percent of [5, 10]) {
      if (increaseWidth ? increaseWidth !== `${percent}%` : width >= required) continue;
      const candidate = even((start.width * (100 + percent)) / 100);
      if (candidate <= limit) width = candidate;
    }
  }
  return { width, height: fixedHeight ? start.height : fitHeight(settings, actions, width) };
}

/** Absolute scroll positions that show the whole area below any clipped or covered part of the scrollport. */
function range({ container, area }) {
  const top = area.y - container.insetTop;
  return {
    min: Math.max(0, Math.ceil(top + area.height - container.height)),
    max: Math.min(container.maxScrollTop, Math.floor(top)),
  };
}

/** A different scroller, a scrolling drag or a movement between actions breaks the sequence. */
function continues(previous, next) {
  const a = previous.container;
  const b = next.container;
  return (
    a.id === b.id &&
    !next.scrollDuringHighlight &&
    b.scrollTop === a.scrollTop + previous.scrollY &&
    a.maxScrollTop === b.maxScrollTop &&
    a.height === b.height &&
    a.width === b.width &&
    a.insetTop === b.insetTop &&
    a.scrollHeight === b.scrollHeight
  );
}

/**
 * Combine consecutive pre-scrolls at the final viewport. Intersect the scrollTop ranges of successive
 * actions in the same container until no single position can show them all. If the run saves a scroll,
 * choose the nearest position in the intersection and report the one-based action numbers.
 * Leave single scrolls and scrolling during a highlight to the presenter.
 */
function planScrolls(actions) {
  const scrolls = [];
  for (let i = 0; i < actions.length; i++) {
    const first = actions[i];
    if (!first.scrollY || first.scrollDuringHighlight) continue;
    let { min, max } = range(first);
    const { kind, id, scrollTop } = first.container;
    if (min > max || (scrollTop >= min && scrollTop <= max)) continue;
    let end = i;
    let moves = 1;
    while (end + 1 < actions.length && continues(actions[end], actions[end + 1])) {
      const next = actions[end + 1];
      const limits = range(next);
      if (Math.max(min, limits.min) > Math.min(max, limits.max)) break;
      min = Math.max(min, limits.min);
      max = Math.min(max, limits.max);
      if (next.scrollY) moves++;
      end++;
    }
    if (moves < 2) continue;
    const position = Math.max(min, Math.min(max, scrollTop));
    scrolls.push({
      beforeAction: i + 1,
      throughAction: end + 1,
      method: first.method,
      caption: first.caption,
      container: { kind, id },
      scrollTop: position,
    });
    i = end;
  }
  return scrolls;
}

/** Scroll positions are valid only at the size where the actions were measured. */
async function optimize(settings, increaseWidth, keep) {
  const { viewport: current, actions } = await readRehearsal();
  if (
    keep &&
    ((settings.fixedWidth && current.width !== settings.start.width) ||
      (settings.fixedHeight && current.height !== settings.start.height))
  )
    throw new Error('Cannot keep a viewport that conflicts with fixed dimensions');
  const viewport = keep
    ? current
    : recommend(
        settings,
        actions.map((action) => viewportExtent(action, settings.start)),
        increaseWidth,
      );
  if (viewport.width !== current.width || viewport.height !== current.height) return { nextAction: 'resize', viewport };
  const scrolls = planScrolls(actions);
  return scrolls.length ? { nextAction: 'combine-scrolls', viewport, scrolls } : { nextAction: 'record', viewport };
}

/** Run one operation, keeping stdout machine-readable. */
async function main() {
  const [operation, ...args] = process.argv.slice(2);
  if (operation !== 'start' && operation !== 'optimize')
    throw new Error(
      'Usage: node viewport.mjs start|optimize [--preset name] [--fixed-width W] [--fixed-height H] [--fixed-ratio W:H] [--orientation horizontal|vertical] [--increase-width 5%|10% | --keep-viewport]',
    );
  const { values } = parseArgs({
    args,
    options: {
      preset: { type: 'string' },
      'fixed-width': { type: 'string' },
      'fixed-height': { type: 'string' },
      'fixed-ratio': { type: 'string' },
      orientation: { type: 'string' },
      'increase-width': { type: 'string' },
      'keep-viewport': { type: 'boolean' },
    },
  });
  const { 'increase-width': increaseWidth, 'keep-viewport': keep } = values;
  if (operation === 'start' && (increaseWidth !== undefined || keep))
    throw new Error('--increase-width and --keep-viewport are only available for optimize');
  if (keep && increaseWidth !== undefined) throw new Error('Cannot combine --keep-viewport and --increase-width');
  const settings = resolve(values);
  const result =
    operation === 'start'
      ? { nextAction: 'explore', viewport: settings.start }
      : await optimize(settings, increaseWidth, keep);
  dimension(String(result.viewport.width), 'width');
  dimension(String(result.viewport.height), 'height');
  console.log(JSON.stringify(result));
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
