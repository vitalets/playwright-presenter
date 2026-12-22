/**
 * Playwright CLI initPage hook for evals. The CLI starts and stops screencasts in tab order.
 * The first tab brackets the attempt, including tabs opened while recording.
 */
import { writeFileSync } from 'node:fs';

/**
 * Maximum gap between events on the same target that count as one scroll. Chromium fires scrollend
 * after each instant scrollTo in a presenter animation. At 1×, we measured gaps of up to 133 ms
 * during a 2 px scroll. The 150 ms threshold stays below the presenter's 200 ms pause afterward.
 */
const MAX_SCROLL_EVENT_GAP_MS = 150;

/** Path to the current recording attempt's scroll log, set by the eval workspace in workspace.ts. */
const SCROLL_LOG_PATH = process.env.PRESENTER_SCROLL_LOG;

/** Install once per browser context, before the skill navigates from the blank tab to the app. */
export default async ({ page }) => {
  const context = page.context();
  if (page !== context.pages()[0]) return;

  const screencast = page.screencast;
  const start = screencast.start.bind(screencast);
  const stop = screencast.stop.bind(screencast);
  let recording;
  let active;

  await context.exposeBinding('__presenterEvalScroll', ({ page, frame }, target, time) => {
    if (!recording || !Number.isInteger(target) || !Number.isFinite(time)) return;
    let targets = active.get(frame);
    if (!targets) {
      targets = new Map();
      active.set(frame, targets);
    }
    const previous = targets.get(target);
    if (!previous || time - previous.time > MAX_SCROLL_EVENT_GAP_MS) {
      recording.push({ tab: context.pages().indexOf(page), target: target === 0 ? 'document' : 'element' });
    }
    targets.set(target, { time });
  });

  await context.addInitScript(() => {
    const ids = new WeakMap([[document, 0]]);
    let next = 1;
    document.addEventListener(
      'scroll',
      (event) => {
        if (!ids.has(event.target)) ids.set(event.target, next++);
        window.__presenterEvalScroll(ids.get(event.target), performance.timeOrigin + event.timeStamp);
      },
      true,
    );
  });
  context.on('page', (tab) => tab.on('framenavigated', (frame) => active?.delete(frame)));
  page.on('framenavigated', (frame) => active?.delete(frame));

  screencast.start = async (options) => {
    await start(options);
    active = new Map();
    recording = [];
    writeFileSync(SCROLL_LOG_PATH, JSON.stringify({ complete: false }));
  };
  screencast.stop = async () => {
    const result = await stop();
    if (recording) {
      writeFileSync(SCROLL_LOG_PATH, JSON.stringify({ complete: true, scrolls: recording }, null, 2));
      recording = undefined;
      active = undefined;
    }
    return result;
  };
};
