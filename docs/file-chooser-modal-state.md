# File choosers and dialogs under playwright-cli

Why a file chooser handled inside `run-code` still left playwright-cli stuck, and how the presenter avoids it.
Researched against `playwright-core` 1.65.1 and `@playwright/cli` 0.1.25 (playwright-core 1.66.0-alpha), in
`lib/coreBundle.js`. Both behave the same. Reproduced with a small page.

## What happened

An app opened its file chooser from a menu item. In `run-code`, `page.waitForEvent('filechooser')`, a click, then
`setFiles()` attached the file, but the CLI also reported `### Modal state - [File chooser]: can be handled by upload`.
After that, every `run-code` and `snapshot` failed with `Tool "browser_run_code_unsafe" does not handle the modal
state`, and only `close` got the session back.

## Why

- **The CLI listens for `filechooser` and `dialog` on every page.** Its `Tab` (`tools/backend/tab.ts`) pushes a modal
  state for every chooser and dialog, whoever triggered it. Since a `filechooser` listener is always attached,
  Playwright always intercepts the chooser: under the CLI, no system file dialog ever opens. The "hang" is only the
  CLI's own modal state.
- **`run-code` races the code against modal states.** It runs inside `tab.waitForCompletion()` →
  `_raceAgainstModalStates()`. When a chooser or dialog shows, `run-code` returns at once with `### Modal state`,
  while the rest of the code keeps running in the background. That's why the file showed up a few seconds late, and
  attached twice after a follow-up `upload`. The race isn't specific to choosers: every tool runs through it.
- **Every tool without `clearsModalState` is then refused** (`defineTabTool`). Only `upload` (`browser_file_upload`)
  and `close` get through for a chooser; `dialog-accept` and `dialog-dismiss` for a dialog. No option or config turns
  the listeners off.
- **`upload`** clears the first chooser state and calls `fileChooser.setFiles()`. When that throws, it puts the state
  back and reports the error, so the agent can retry. A second `upload` with no state left fails.

## Why the CLI does it

The flow comes from Playwright MCP, where the agent has only snapshot refs and tools, no Playwright API. Intercepting
the chooser keeps the system dialog from blocking the browser, and the modal state tells the agent to call `upload`
next. The two-step `click` → `upload` flow is intentional, and the guard is deliberate
([microsoft/playwright-mcp#515](https://github.com/microsoft/playwright-mcp/issues/515)). A one-call "click and
upload" tool was proposed and closed as not planned
([microsoft/playwright#43546](https://github.com/microsoft/playwright/issues/43546)). There's no way to give the CLI
files ahead of time.

## What the presenter does

- **A click declares the chooser or dialog it opens** (`click(locator, caption, { dialog })`). Right before the real
  click, it adds a one-off listener for that event (`waitForEvent`), answers it (`setFiles`, `accept`, `dismiss`)
  and the listener is gone after. The guard below leaves events with such a listener to it.
- **The helpers and `scenario()` take the page's `filechooser` and `dialog` listeners over while they run**
  ([`src/dialog-guard.ts`](../src/dialog-guard.ts)). They add their own listener first, then remove the others (the
  CLI's), and put them back when done. Adding first matters: with no `filechooser` listener, Playwright stops
  intercepting choosers and a headed browser would open the system dialog; with no `dialog` listener, Playwright
  dismisses dialogs on its own. While taken over:
  - A chooser or dialog that a click declares, or that the code waits for itself, is left to it.
  - Any other chooser fails the step; any other dialog is dismissed and fails the step. The error shows the
    declaration to add to the click.
  - A chooser's event comes just after the click resolves, so the check runs after one round trip to the page.
- This relies on the CLI's listeners being ordinary page listeners, an implementation detail.
  [`test/bundle/pw-cli-run.spec.ts`](../test/bundle/pw-cli-run.spec.ts) checks it with the real CLI.

Taking the listeners over only while presenter code runs keeps the CLI's behavior for everything else: while
exploring, a chooser or dialog still shows as a modal state the agent can see and handle.

Native choosers and dialogs never show in a recording, so a declaring click draws its own
([`src/dialogs/`](../src/dialogs/)). A drawn dialog shows before the real click: an `alert` blocks the
page, and overlays can't render until it's answered. A drawn file picker shows after it, once the chooser is caught.
