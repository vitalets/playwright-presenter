/**
 * A short pause before the presenter's first move on a page, so viewers take in the page before the pointer starts
 * moving. Without it, the first helper call moves the pointer as soon as the page shows up, which is hard to follow.
 *
 * It lives in the presenter rather than as a wait in the scenario because:
 * - It runs once per page, so a tab opened mid-scenario (e.g. by a link) gets its pause too, with no extra wait for
 *   the scenario author to remember.
 * - Helpers skip it with the rest of the visuals when the presenter is disabled (e.g. a test run without a video),
 *   while a `page.waitForTimeout()` in the scenario would slow every run.
 *
 * It's short (`startPauseMs`, 500 ms by default): the time between starting the recording and the first helper call
 * already shows the still page.
 */

import type { PresenterState } from './state.js';

/** Pauses on the first call for a page; later calls return right away. */
export async function pauseAtStart(state: PresenterState): Promise<void> {
  if (state.started) return;
  state.started = true;
  await state.wait(state.options.startPauseMs);
}
