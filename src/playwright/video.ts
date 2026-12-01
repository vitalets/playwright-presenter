import type { PlaywrightWorkerOptions, TestInfo } from '@playwright/test';

/** Mirrors Playwright's own decision whether the current test run records a video (`shouldCaptureVideo`). */
export function recordsVideo(video: PlaywrightWorkerOptions['video'] | undefined, testInfo: TestInfo): boolean {
  if (!video) return false;
  let mode: string = typeof video === 'string' ? video : video.mode;
  if (mode === 'retry-with-video') mode = 'on-first-retry';
  return (
    mode === 'on' ||
    mode === 'retain-on-failure' ||
    mode === 'retain-on-failure-and-retries' ||
    (mode === 'on-first-retry' && testInfo.retry === 1) ||
    (mode === 'on-all-retries' && testInfo.retry > 0) ||
    (mode === 'retain-on-first-failure' && testInfo.retry === 0)
  );
}
