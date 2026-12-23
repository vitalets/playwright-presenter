# New tabs

When a step opens a new tab, its action starts waiting for the tab (the page's `popup` event) before the click, and
returns the tab. `step` returns it too: keep it in a variable for the steps that follow.

- Keep everything in one scenario file. Call the helpers through `page.presenter`, with locators from the new tab,
  and pass the tab to `highlightPageHeading`.
- While exploring, `tab-list` and `tab-select <n>` switch the tab that `run-code` and `snapshot` see: after
  `tab-select 1`, `page` in `run-code` is the new tab, and `page.presenter` works there too.

Once the video moves to a new tab, stay there. Never close it or switch back. If the plan needs to return
to an earlier page, use `goto` in the new tab to open that page again.

## Recording files

Each tab records separately. Keep `video.webm` and its siblings `video-1.webm`, `video-2.webm`, … in opening
order. Delete all of them when discarding an attempt. For the kept attempt pass only `video.webm` to
`post-process.mjs`. It joins the videos at the tab opening times and removes the additional recordings.
