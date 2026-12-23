# Changelog

> This project follows the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

## [0.2.0] - 2026-12-23

- Skill: change the mobile viewport preset from 390×844 to 390×694 (9:16), the ratio of Reels and Shorts, so mobile
  videos play without bars or cropping. 9:19.5 stays a standard mobile ratio for pages that need the height.
- Fix `click()`, `hover()`, `fill()` and `highlight()` on elements inside an iframe that doesn't start at the top left
  of the page: they failed with "can't be scrolled into view" near the iframe's bottom edge, drew the selection off
  the element, and logged wrong `getActions()` estimates. An iframe below the fold now scrolls the page into view.

## [0.1.4] - 2026-12-15

- Add `scenario()`: runs a scenario as numbered steps and reports the steps that passed or the one that failed.
- Make `highlightPageHeading()` skip section headings: the page heading is now the only visible `h1`, or else the
  only visible `h2`. Several headings at that level, or only `h3`–`h6`, mean the page has none.
- Fix a click that opens a file chooser or a JS dialog making whatever was behind the trigger (e.g. a card behind a
  closing menu) show its hover state: after the click, the real mouse now leaves the page until the next action.
- Remove the `timeout` option: helpers wait for a visible match up to the page's default timeout
  (`page.setDefaultTimeout()`).
- Rename `configure()` to `setOptions()`, and replace the `options` getter with `getOptions()`.
- Make the cursor a bit bigger, and animate a press on click, with the ripple starting when the press bottoms out.
  The real click follows 100 ms later, so the ripple is visible before the page reacts.
- Add the `cursorSize` option (default 40 px), and a matching skill input.
- Raise the `startPauseMs` default from 500 to 1500 ms, so the video shows the page before the pointer moves even when
  the scenario runs right after `video-start`.
- Fade every video out at the end, dimming its last frame halfway to black, and repeat that frame when the
  recording ends too soon for it.
- Add `click(locator, caption, { dialog })`: declares the file chooser (`upload`) or JS dialog (`alert`, `confirm`,
  `prompt`, `beforeunload`) the click opens. A big drawn picker or dialog shows the pointer answering it, then the
  real one is answered the same way.
- Handle file choosers and dialogs while `scenario()` and the helpers run, so they no longer leave playwright-cli in a
  modal state that blocks every later command. An undeclared one fails its step; a dialog is dismissed.
- Skill: take files to upload only from the caller and stop at planning when one is missing; ask the user only when
  an ask tool is available and `CI` isn't set; make `cleanup.js` work from a fresh session.

## [0.1.3] - 2026-12-02

## [0.1.2] - 2026-12-01

- Initial release

[unreleased]: https://github.com/vitalets/playwright-presenter/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/vitalets/playwright-presenter/compare/v0.1.4...v0.2.0
[0.1.4]: https://github.com/vitalets/playwright-presenter/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/vitalets/playwright-presenter/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/vitalets/playwright-presenter/releases/tag/v0.1.2
