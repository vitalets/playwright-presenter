/**
 * Calculate CSS viewport dimensions. Both commands print {"viewport":{"width":…,"height":…}}.
 *
 *   node viewport.mjs start --width 640
 *   playwright-cli --raw run-code 'page => page.presenter.getActions()' | node viewport.mjs recommend --width 640
 *
 * Pass the original preferences to both commands and only the completed rehearsal's actions to recommend.
 * Use --widen 5 or --widen 10 to try reflow at a percentage above the original free width.
 */

import { parseArgs } from 'node:util';
import { readActions } from './actions.mjs';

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
    throw new Error('Expected a positive --ratio W:H');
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
  const w = dimension(options.width, 'width');
  const h = dimension(options.height, 'height');
  const ratio = parseRatio(options.ratio);
  const orientation = options.orientation;
  if (orientation !== undefined && !['horizontal', 'vertical'].includes(orientation))
    throw new Error('Expected --orientation horizontal or vertical');
  if (w && h && ratio && w / h !== ratio) throw new Error('Dimensions conflict with --ratio');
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
  let required = vertical ? width : 0;
  let distant = false;
  for (const { maxY } of actions) {
    if (even(maxY) > limit) distant = true;
    else required = Math.max(required, maxY);
  }
  if (required <= 0 || (distant && required <= start.height)) return start.height;
  const standard = Math.min(...ratios.map((r) => derived(width / r)).filter((h) => h >= required && h <= limit));
  return standard * 100 <= required * 115 ? standard : even(required);
}

/** Prefer the smallest widening that clears the cursor. Explicit widening also allows testing layout reflow. */
function recommend(settings, actions, widen) {
  const { start, fixedWidth, fixedHeight, ratio, vertical, maxHeight } = settings;
  if (widen !== undefined && (fixedWidth || ratio || !['5', '10'].includes(widen)))
    throw new Error('--widen requires 5 or 10 and a free width without a fixed ratio');
  if (fixedHeight && fixedWidth) return start;
  if (ratio) return scale(settings, actions);

  let width = start.width;
  if (!fixedWidth) {
    const required = Math.max(...actions.map((a) => a.maxX));
    const limit = vertical ? (fixedHeight ? start.height : maxHeight) : Infinity;
    for (const percent of [5, 10]) {
      if (widen ? percent !== Number(widen) : width >= required) continue;
      const candidate = even((start.width * (100 + percent)) / 100);
      if (candidate <= limit) width = candidate;
    }
  }
  return { width, height: fixedHeight ? start.height : fitHeight(settings, actions, width) };
}

/** Run one operation, keeping stdout machine-readable. */
async function main() {
  const [operation, ...args] = process.argv.slice(2);
  if (operation !== 'start' && operation !== 'recommend')
    throw new Error(
      'Usage: node viewport.mjs start|recommend [--preset name] [--width W] [--height H] [--ratio W:H] [--orientation horizontal|vertical]',
    );
  const { values } = parseArgs({
    args,
    options: {
      preset: { type: 'string' },
      width: { type: 'string' },
      height: { type: 'string' },
      ratio: { type: 'string' },
      orientation: { type: 'string' },
      widen: { type: 'string' },
    },
  });
  if (operation === 'start' && values.widen !== undefined) throw new Error('--widen is only available for recommend');
  const settings = resolve(values);
  const viewport =
    operation === 'start'
      ? settings.start
      : recommend(
          settings,
          (await readActions()).map((action) => viewportExtent(action, settings.start)),
          values.widen,
        );
  dimension(String(viewport.width), 'width');
  dimension(String(viewport.height), 'height');
  console.log(JSON.stringify({ viewport }));
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
