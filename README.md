# playwright-presenter

[![lint](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml)
[![test](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/playwright-presenter)](https://www.npmjs.com/package/playwright-presenter)
[![license](https://img.shields.io/npm/l/playwright-presenter)](https://github.com/vitalets/playwright-presenter/blob/main/LICENSE)

Agent skill and Playwright library for polished demo videos of web apps.

**Example prompt:**

```text
Use playwright-presenter to make a video of ordering a pizza.
```

<sub>Run in a pizza-shop project.</sub>

**Check the generated video:**

https://github.com/user-attachments/assets/cfea7c6f-f9d3-4eda-a91f-980ad171d616

## Use cases

| Use case              | Example prompt                                                           |
| --------------------- | ------------------------------------------------------------------------ |
| Pull request evidence | _record a video of the new dark mode toggle from this branch_            |
| Bug reports           | _reproduce the bug where the cart total doesn't update…_                 |
| Release notes         | _make a video of the features added since v1.2_                          |
| Demos                 | _demo the checkout flow from the landing page to the order confirmation_ |
| Docs                  | _record a video guide on inviting a team member_                         |

You can also provide the exact scenario steps:

```text
Use playwright-presenter to make a video of ordering a pizza:

1. Open the pizza menu, caption: "Pizza menu".
2. Highlight the available pizza cards.
3. Select the first pizza.
4. Increase the quantity to 2.
5. Add the pizzas to the cart.
```

## What Presenter adds

- Auto highlights with generated captions
- Smooth pointer movement and click ripples
- Auto-scrolling
- Character-by-character typing
- File uploads and dialogs handling
- Automatic video trimming (skill)
- Multi-tab scenarios (skill)

## How to use

### Install the `playwright-presenter` skill

Global installation (the skill will be available in any project):

```bash
npx skills add --global vitalets/playwright-presenter
```

Project-level installation:

```bash
npx skills add vitalets/playwright-presenter
```

Requires [Playwright CLI](https://playwright.dev/agent-cli/introduction) **1.59+**. If it's missing, the skill will suggest installing it.

### Ask your agent to make a video

Mention the `playwright-presenter` skill and describe what to present:

```text
Use playwright-presenter to <what to present>
```

Or invoke the skill explicitly using your agent's syntax:

- **Claude Code**: `/playwright-presenter ...`
- **Codex**: `$playwright-presenter ...`

### How the skill works

1. **Collect context:** Review the user prompt, source code, and diff.
2. **Plan:** Write the steps in `plan.md`.
3. **Explore:** Run the app and try the steps from the `plan.md`, writing the script in `scenario.js`.
4. **Record video:** Replay the script in the browser with recording enabled and save it as `video.webm`.
5. **Post-process:** Use FFmpeg to cut idle time and export the final video as `video.mp4`.

### Skill inputs

Describe a feature, user flow, or bug. The other inputs are optional.

| Input                      | Default                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| What to show               | The user's request                                                         |
| App URL                    | The agent checks he project source and starts the app if needed.           |
| How to auth                | The agent tries to re-use the auth from your Playwright tests if possible. |
| Output dir                 | `recordings/<date>/recording-<N>/`                                         |
| Video size                 | 1280 px wide, with a height that fits the steps                            |
| Frame rate                 | 25 fps                                                                     |
| Video format (MP4 or WebM) | MP4                                                                        |
| Size limit (MB)            | -                                                                          |

You can also change any other parameter of the video, e.g. cursor size, [high density](#high-density-recordings),
or no fade-out at the end: just ask.

Example prompt with inputs:

```text
Make a video of creating todo items:
- app: http://localhost:3000
- screen: 1920×1080
- save to docs/videos
- max size 10 MB
```

### Output

Each run writes artifacts to its output directory:

```text
recordings/2026-12-01/recording-1/
├── plan.md       # the steps the video shows
├── scenario.js   # the Playwright script that recorded the video
└── video.mp4     # the final video
```

### Authentication

If the app needs sign-in, the agent signs in before recording, so the video shows the app, not the sign-in page:

- **Reuse your browser's sign-in.** Most apps are already signed in in your own Chrome. Ask the agent to reuse it: it
  copies only that app's session from your browser, then records in a separate, clean browser. Chrome asks you to
  allow the connection.

  ```text
  playwright-presenter: ...
  - Reuse the sign-in from my Chrome.
  ```

  This needs Chrome 144+ with remote debugging switched on at `chrome://inspect/#remote-debugging`.

- **Reuse your end-to-end tests' sign-in.** When the project has Playwright tests, the agent can sign in the same way
  they do: a saved storage state, a setup project, or test user credentials. This is done automatically.

### Video trimming

The skill automatically cuts the pauses left by the agent thinking between steps and converts the video to MP4.
When the scenario opens new tabs, each tab is recorded to its own file, and they are joined into one video.
This requires a full `ffmpeg` on `PATH`; without it, the video stays
untrimmed WebM.

### High density videos

By default, Playwright records videos at standard pixel density.
If you have a HiDPI (Retina) display, you can request **high density** for sharper text and UI details:

```text
playwright-presenter: make a video of ordering a pizza.
- video width 960
- high density
- 30 fps
```

**Notes:**

- Recording at 2× density opens a real browser window.
- Scrollbars may appear in the video.
- Video files are larger.

### Approve before recording

Ask the agent to stop and show you the steps before it records:

```text
playwright-presenter: ...
Show the plan for my approval.
```

The agent stops and waits for your OK, then records. You choose when it stops:

- **After planning** (the default): the agent reads the app's source and writes the steps to `plan.md`, without opening the app. Use this to check the scenario quickly, before any browser runs. It's quick, but menu names and expected texts are guesses from the source and can still change.
- **After exploration**: say "approve after exploring". The agent first runs the steps on the live app without recording, then shows the checked `plan.md`. What you approve is what the video will show.

### Attach video to GitHub

To play the video inline in a GitHub pull request, issue or comment, [upload it](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files) and put the link on its own line, with blank lines around it:

```markdown
Video evidence:

https://github.com/user-attachments/assets/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

Other text...
```

## Library

You can use the `playwright-presenter` library to get highlight APIs in your Playwright scripts.

### Install

```bash
npm i -D playwright-presenter
```

Requires Playwright 1.59+.

### Usage

```ts
import { test } from '@playwright/test';
import { Presenter } from 'playwright-presenter';

test.use({ video: 'on' });

test('add a todo', async ({ page, context }) => {
  const presenter = new Presenter(context);
  await page.goto('/');
  await presenter.highlightPageHeading('Todos page');
  await presenter.fill(page.getByPlaceholder('What needs to be done?'), 'Buy milk');
  await presenter.click(page.getByRole('button', { name: 'Add' }));
  await presenter.highlight(page.getByRole('listitem'), 'New todo added');
});
```

The presenter shows visuals only on pages that record a video, so the same spec also runs fast as a normal test.

### Documentation

The full API and options are in the library reference:

- [Released](https://github.com/vitalets/playwright-presenter/blob/main/skills/playwright-presenter/references/presenter-lib.md):
  matches the released skill.
- [Dev](https://github.com/vitalets/playwright-presenter/blob/main/skills-dev/playwright-presenter/references/presenter-lib.md):
  the latest changes, not released yet.

## License

[MIT](LICENSE)
