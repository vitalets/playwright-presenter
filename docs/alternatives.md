# Alternatives

Other ways to get a demo-quality Playwright video, and why playwright-presenter doesn't use them. Researched
2026-11-26 against Playwright 1.65.1, `@playwright/cli` 0.1.25 and `@playwright/mcp` 0.0.86. Download counts are
npm weekly figures for 2026-11-19..25.

## Summary

- **Native Playwright can't replace the helpers.** `page.screencast` (1.59+) offers `showActions` (an arrow cursor, a
  locator-code title, a point marker and a highlight box), `showChapter` (a full-page card) and `showOverlay` (raw
  HTML). Nothing draws a hand pointer, a drag-selection or a caption placed next to an element. `showOverlay` is the
  right primitive, and it's what playwright-presenter is built on.
- **No library fits.** Cursor libraries inject DOM elements into the page, and most target Puppeteer. Demo-video tools
  own the recording pipeline or post-process traces, so they don't fit a `playwright-cli video-start` flow.
- **Agent skills exist, but none ships a reusable helper.** They tell the agent to write ad-hoc `showOverlay` code
  for each video.

## Native Playwright

| Version | Feature                                                                                                                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.59    | [`page.screencast`](https://playwright.dev/docs/api/class-screencast): `start`/`stop`, `showActions`, `showChapter`, `showOverlay`/`showOverlays`/`hideOverlays`, `onFrame`.                                            |
| 1.60    | `locator.highlight({ style })` and `page.hideHighlight()`.                                                                                                                                                              |
| 1.64    | `fps` for videos; `showActions({ style: { point, highlight, title } })` as CSS; the cursor moves along an eased path and survives navigations; VP9. All video options are in playwright-cli and Playwright MCP as well. |

Source: [release notes](https://playwright.dev/docs/release-notes). 1.50–1.58 and 1.65 have nothing on video
decoration. `showActions({ cursor: 'none' | 'pointer' })` is in the 1.65.1 types; the release notes don't give its
version.

| Feature                    | Native option                                                                                                                                                                                                       | Verdict                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Hand pointer               | `showActions({ cursor: 'pointer' })` is an arrow. `style` doesn't cover the cursor image.                                                                                                                           | No                                          |
| Drag-selection             | `style.highlight` and `locator.highlight()` draw a static box around one target. `locator.highlight()` also shows a locator tooltip.                                                                                | Partly                                      |
| Captions                   | The action title always shows locator text; it can only be restyled or hidden. `showChapter` covers the page with a blurred card.                                                                                   | Partly; `showOverlay` takes any HTML        |
| Scroll to a highlight      | Actions scroll their target into view; nothing scrolls for a highlight.                                                                                                                                             | No                                          |
| Click ripple               | `style.point` is a static marker. A ripple works if `style.point` references `@keyframes` defined in a `showOverlay` `<style>` (verified by experiment), but it comes with the native cursor and the native timing. | Possible, not adopted                       |
| Not in the DOM or snapshot | `showOverlay` draws above the page for the recorder.                                                                                                                                                                | Yes; this is what playwright-presenter uses |

Related issues:

- [#42629](https://github.com/microsoft/playwright/issues/42629) (closed): `showOverlay`/`showChapter` were hidden
  behind top-layer elements (modal `<dialog>`, popovers).
- [#42796](https://github.com/microsoft/playwright/issues/42796) (closed): a stale overlay was left behind by the
  video "show" feature.
- [#6629](https://github.com/microsoft/playwright/issues/6629) "Show the cursor on a video recording" was closed by
  the stale bot in 2022; the thread points to Trace Viewer. No open request for a custom cursor image or a caption API
  was found. Asking upstream for `showActions({ cursor: { html, hotspot } })` would let the pointer code go.

## Libraries

| Package                                                                                                                                                  | What it does                                                                                                           | Why it doesn't fit                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [ghost-cursor](https://github.com/Xetera/ghost-cursor) (93k/week)                                                                                        | Human-like mouse paths for Puppeteer, to avoid bot detection. Optional debug overlay.                                  | No visible cursor for video; Puppeteer-first.                               |
| [ghost-cursor-playwright](https://github.com/reaz1995/ghost-cursor-playwright) (6.5k/week)                                                               | Playwright port of ghost-cursor.                                                                                       | The debug cursor is a DOM element, so it's in the DOM and snapshots.        |
| [mouse-helper](https://github.com/cenfun/mouse-helper) (1.3k/week)                                                                                       | Shows the mouse position for screenshots.                                                                              | DOM-injected; last published 2023.                                          |
| [testreel](https://github.com/greentfrapp/testreel) (2.7k/week)                                                                                          | Product videos from JSON-defined steps: animated cursor, click ripple, window chrome, zoom.                            | Its own recorder and ffmpeg post-processing.                                |
| [playwright-recast](https://github.com/ThePatriczek/playwright-recast) (9.8k/week)                                                                       | Narrated demo videos from `trace.zip`: cursor, ripple, subtitles, TTS, zoom.                                           | Needs traces and ffmpeg; a different pipeline. The closest peer.            |
| [playwright-recorder-plus](https://github.com/MuTsunTsai/playwright-recorder-plus) (4.4k/week)                                                           | Higher-quality recording: screencast frames piped into ffmpeg.                                                         | Encoding only, no decoration.                                               |
| [playwright-showcase](https://www.npmjs.com/package/playwright-showcase)                                                                                 | Plays tests as a paced, narrated demo in a visible browser.                                                            | Live playback, not a recording.                                             |
| [puppeteer-screen-recorder](https://www.npmjs.com/package/puppeteer-screen-recorder), [playwright-video](https://www.npmjs.com/package/playwright-video) | Recording only.                                                                                                        | Puppeteer; superseded by native recording.                                  |
| [iris](https://github.com/Dylan-Nihilo/iris)                                                                                                             | macOS Swift recorder: renders a pointer, click rings and captions after recording, cuts idle time. Has an agent skill. | macOS only, so no Linux CI; no drag-selection. Inspired `post-process.mjs`. |

ghost-cursor users repeatedly ask for a visible cursor in recordings (issues
[#34](https://github.com/Xetera/ghost-cursor/issues/34), [#46](https://github.com/Xetera/ghost-cursor/issues/46),
[#71](https://github.com/Xetera/ghost-cursor/issues/71)); the maintainers treat the cursor as debug-only. Its other
common requests are Playwright support, precise targeting of rounded or overlapping elements, and speed control. Its
breakages came from Puppeteer internals, which is why playwright-presenter uses only public Playwright APIs.

## Agent tooling

**playwright-cli** documents `video-start --cursor`, `video-show-actions`, `video-chapter` and "hero scripts" through
`run-code --filename` that call `showOverlay` directly. It says to "hand-craft your own beautiful overlay via
`showOverlay()`" but ships no reusable helper. `playwright-cli install --skills` installs only its own bundled skill;
there's no way to register third-party skills.

**Playwright MCP** has the same video tools behind `--caps=devtools` (`browser_start_video`,
`browser_video_show_actions`, `browser_video_chapter`, `browser_highlight` and others). `browser_run_code_unsafe`
takes a `filename`, so the [single-file bundle](./bundle.md) loads there too. One skill author warns that MCP tool
round-trips become dead air in the recording.

Skills found on GitHub:

| Skill                                                                                                                                  | Approach                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [wreality/playwright-walkthrough](https://github.com/wreality/playwright-walkthrough/blob/main/skills/playwright-walkthrough/SKILL.md) | Chapter cards, `showActions`, smooth scrolling, a fake cursor dot, Driver.js spotlight. |
| [dimagi/commcare-connect ui-demo](https://github.com/dimagi/commcare-connect/blob/main/.claude/skills/ui-demo/SKILL.md)                | Verify, then record with `showOverlay`/`showChapter`, captions or voiceover.            |
| [sul-dlss/argo-b3 screencast](https://github.com/sul-dlss/argo-b3/blob/main/.agents/skills/screencast/SKILL.md)                        | Captioned screencast with playwright-cli, checked frame by frame, under 10 MB.          |
| [microsoft/vscode launch](https://github.com/microsoft/vscode/blob/main/.agents/skills/launch/SKILL.md)                                | Drives Code OSS with playwright-cli and records through one `run-code` file.            |
| [posit-dev/positron positron-demo-video](https://github.com/posit-dev/positron/blob/main/.claude/skills/positron-demo-video/SKILL.md)  | Repo-specific `narrate()`/`showOverlay()` and `humanClick()` helpers.                   |
| [larohra/skills playwright-demo-video](https://github.com/larohra/skills/blob/main/skills/playwright-demo-video/SKILL.md)              | Playwright plus an ffmpeg editing pipeline: narration, music, highlight PNG overlays.   |

`anthropics/skills`, `github/awesome-copilot` and `vercel-labs/agent-skills` had no demo-recording skill.
`openai/skills` and skills.sh weren't checked.

## Comparison

✔ yes, ◐ partly, ✘ no.

| Option                        | Hand pointer | Drag-selection | Captions      | Scroll to highlight | Click ripple | Outside the DOM | playwright-cli / MCP |
| ----------------------------- | ------------ | -------------- | ------------- | ------------------- | ------------ | --------------- | -------------------- |
| playwright-presenter          | ✔            | ✔              | ✔             | ✔                   | ✔            | ✔               | ✔                    |
| `showActions`                 | ✘ (arrow)    | ✘ (static box) | ◐ (locator)   | ✘                   | ◐            | ✔               | ✔                    |
| `showChapter` / `showOverlay` | ✘            | ✘              | ◐ / ✔ (HTML)  | ✘                   | ✘            | ✔               | ✔                    |
| `locator.highlight`           | ✘            | ◐ (box)        | ✘             | ✘                   | ✘            | ?               | ✔                    |
| ghost-cursor(-playwright)     | ✘            | ✘              | ✘             | ✘                   | ✘            | ✘               | ✘                    |
| mouse-helper                  | ◐ (dot)      | ✘              | ✘             | ✘                   | ✘            | ✘               | ✘                    |
| testreel                      | ✔ (post)     | ✘              | ?             | ✘                   | ✔            | ✔ (post)        | ✘                    |
| playwright-recast             | ✔ (post)     | ✘              | ✔ (subtitles) | ✘                   | ✔            | ✔ (post)        | ✘                    |
