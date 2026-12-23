# File uploads and dialogs

Declare every file chooser and JavaScript dialog on its triggering presenter click, including during
exploration. See [click options](presenter-lib.md#clicks-and-dialogs). An undeclared trigger can leave
the CLI blocked in a modal state while `run-code` continues in the background.

## Before clicking

- Never click the trigger directly, use `waitForEvent('filechooser')` or `page.on('dialog')`, or use
  the CLI's `upload` and `dialog-*` commands.
- **Write down each dialog's type and exact message while exploring:** the click fails when the real one differs.
  For `beforeunload` the browser supplies the message, so declare only its type and answer.

## Upload and verify

- **Use only files the caller supplies**, with absolute paths. Never create, pick, or
  download a file yourself. Use only filenames in captions, `plan.md`, and the report.
- **The upload's check waits for what the app shows for the files** (e.g. the attached image's preview, the imported
  rows) and asserts their exact count, which also catches a duplicate. It may take seconds to show: never upload
  again because it's late.

## Recover from a modal state

- **If a modal state shows anyway** (`### Modal state` in the output, or commands failing with "does not handle the
  modal state"), don't retry: run `playwright-cli close`, then `cleanup.js` in a new session.
