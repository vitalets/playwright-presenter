/** The `presenter` fixture for Playwright Test, exported as `playwright-presenter/test`. */
import { test as base } from '@playwright/test';
import { createPresenter, type Presenter, type PresenterOptions } from '../index.js';
import { recordsVideo } from './video.js';

export type { HighlightOptions, Presenter, PresenterOptions } from '../index.js';

export type PresenterFixtureOptions = Omit<PresenterOptions, 'enabled'> & {
  /**
   * `'when-recording'` (default) enables the visuals only when the test records a video, so specs stay fast and
   * still work as normal tests otherwise. Disabled helpers only perform the real actions.
   */
  enabled?: boolean | 'when-recording';
};

/**
 * Adds the `presenter` fixture and the `presenterOptions` option. Combine it with your own test:
 * `export const test = mergeTests(base, presenterTest);`
 */
export const presenterTest = base.extend<{ presenterOptions: PresenterFixtureOptions; presenter: Presenter }>({
  presenterOptions: [{}, { option: true }],
  presenter: async ({ page, video, presenterOptions }, use, testInfo) => {
    const { enabled = 'when-recording', ...options } = presenterOptions;
    const presenter = await createPresenter(page, {
      ...options,
      enabled: enabled === 'when-recording' ? recordsVideo(video, testInfo) : enabled,
    });
    await use(presenter);
    await presenter.dispose();
  },
});
