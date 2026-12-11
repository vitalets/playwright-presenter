# Changelog

> This project follows the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

- Add `scenario()`: runs a scenario as numbered steps and reports the steps that passed or the one that failed.
- Remove the `timeout` option: helpers wait for a visible match up to the page's default timeout
  (`page.setDefaultTimeout()`).
- Rename `configure()` to `setOptions()`, and replace the `options` getter with `getOptions()`.
- Make the cursor a bit bigger, and animate a press on click, with the ripple starting when the press bottoms out.
- Add the `cursorSize` option (default 40 px), and a matching skill input.
- Raise the `startPauseMs` default from 500 to 1500 ms, so the video shows the page before the pointer moves even when
  the scenario runs right after `video-start`.
- Fade every video out at the end, dimming its last frame halfway to black, and repeat that frame when the
  recording ends too soon for it.

## [0.1.3] - 2026-12-02

## [0.1.2] - 2026-12-01

- Initial release

[unreleased]: https://github.com/vitalets/playwright-presenter/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/vitalets/playwright-presenter/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/vitalets/playwright-presenter/releases/tag/v0.1.2
