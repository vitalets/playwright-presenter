# playwright-presenter

[![lint](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/lint.yml)
[![test](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml/badge.svg)](https://github.com/vitalets/playwright-presenter/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/playwright-presenter)](https://www.npmjs.com/package/playwright-presenter)
[![license](https://img.shields.io/npm/l/playwright-presenter)](https://github.com/vitalets/playwright-presenter/blob/main/LICENSE)

Agent skill and Playwright library for polished demo videos of web apps. [Install a skill](#1-install-the-playwright-presenter-skill), open any project and ask for a video.

**Example prompt:**

```text
/playwright-presenter make a video of a pizza ordering flow in my app
```

**Check the generated video:**

https://github.com/user-attachments/assets/cfea7c6f-f9d3-4eda-a91f-980ad171d616

[See more video examples](GALLERY.md).

## How to install the skill

Just ask your agent:

```text
Install or update the playwright-presenter skill:
https://github.com/vitalets/playwright-presenter
```

Or use [skills.sh](https://www.skills.sh/):

```bash
npx skills add vitalets/playwright-presenter
```

We recommend installing globally, so it’s available in any project.

The skill requires [Playwright CLI](https://playwright.dev/agent-cli/introduction) **1.59+**.
If it's missing, the agent will suggest installing it on the first run.

## When to use it

| Use case                         | Example prompt                                       |
| -------------------------------- | ---------------------------------------------------- |
| Attach a video to a pull request | _Make a video of the new chat UI from this branch_   |
| Reproduce a reported bug         | _Record what happens when the approval flow fails_   |
| Demo a prototype                 | _Record a walkthrough of the new profile page_       |
| Create a video guide             | _Record a step-by-step tutorial on placing an order_ |
| Add a video to release notes     | _Record a quick tour of what’s new in v1.2_          |

You can also provide the exact steps:

```text
Use playwright-presenter to make a video of ordering a pizza:

1. Open the pizza menu. Caption "Pizza Planet"
2. Highlight the available pizza cards
3. Select the first pizza
4. Increase the quantity to 2
5. Add the pizzas to the cart
```

## When not to use it

Playwright Presenter is focused on recording the **real app behavior**. If your video doesn't need footage of the app, ask any frontier model to build it without any skills.

## Comparison with native Playwright recording

Playwright has a built-in [screencast API](https://playwright.dev/docs/release-notes#-screencast) with overlays and annotations. But the videos it produces look rather technical.

This project builds on that API to produce a polished, ready-to-share video in one shot. It adds:

- Automatic highlights and context-aware captions
- Viewport selection to minimize scrolling
- Smooth animations and pauses
- Natural pointer movement and click ripples
- Character-by-character typing
- Handling of alert dialogs and file uploads
- Multi-page scenarios as a single video

## How the skill works

1. **Collect context:** Analyze the user prompt, source code, and diff.
2. **Plan:** Write the steps in `plan.md`.
3. **Explore:** Run the app and try the steps from `plan.md`, writing the script in `scenario.js`.
4. **Record video:** Replay the script in the browser with recording enabled, save `video.webm`.
5. **Post-process:** Use FFmpeg to cut idle time and export the final video as `video.mp4`.

## How to use

### 1. Install the `playwright-presenter` skill

Just ask your agent:

```text
Install or update the playwright-presenter skill:
https://github.com/vitalets/playwright-presenter
```

Or use [skills.sh](https://www.skills.sh/):

```bash
npx skills add vitalets/playwright-presenter
```

We recommend installing globally, so it’s available in any project.

The skill requires [Playwright CLI](https://playwright.dev/agent-cli/introduction) **1.59+**.
If it's missing, the agent will suggest installing it on the first run.

### 2. Ask your agent to make a video

Mention the `playwright-presenter` skill and describe what to present:

```text
Use playwright-presenter to <what to present>
```

Or invoke the skill explicitly using your agent's syntax:

- **Claude Code**: `/playwright-presenter ...`
- **Codex**: `$playwright-presenter ...`

### 3. Improve the video (if needed)

The skill tries to produce good videos in one shot. If something is wrong, ask for changes in a follow-up message:

```text
Record one more time: 
- highlight the total price before checkout, caption "The total price"
```

```text
Skip the sign-up step and start from the dashboard
```

The agent reuses the plan and scenario from the previous run, to save your time and tokens.

> [!TIP]
> Ensure you're on the latest version of the skill.
> [Update](#1-install-the-playwright-presenter-skill) it regularly to get the bug fixes and new features.

### Skill inputs

The only required input is what to present: describe a feature, bug, or step-by-step flow.
The other inputs are optional.

| Input                      | Default                                                    |
| -------------------------- | ---------------------------------------------------------- |
| What to show               | -                                                          |
| App URL                    | Discovered from the project sources                        |
| How to sign in             | Discovered from the project tests                          |
| Output dir                 | `recordings/<date>/recording-<N>/`                         |
| Viewport                   | `desktop`, `tablet`, `mobile`, aspect ratio, or exact size |
| Frame rate                 | 25 fps                                                     |
| Video format (MP4 or WebM) | MP4                                                        |
| Size limit (MB)            | -                                                          |

You can also change other settings in the prompt, such as the cursor size, [pixel density](#high-density-videos),
or the fade-out effect.

Example prompt with inputs:

```text
Make a video of creating todo items:
- app: http://localhost:3000
- mobile viewport
- max size 10 MB
- save to docs/videos
```

### Output

Each run writes artifacts to its output directory:

```text
recordings/2026-12-01/recording-1/
├── plan.md       # the plain-text steps 
├── scenario.js   # the Playwright script
└── video.mp4     # the final video
```

<details>
<summary>Example <code>plan.md</code></summary>

```markdown
# Add two pizzas to the cart

## Setup

- Start the app with `npm run dev`.
- Open `http://localhost:<port>`.
- Use a 1280×720 browser window and an empty cart.

## Steps

1. ✅ Show the pizza cards on `/menu`. Caption: "Pizza Planet".
2. ✅ Pick "Margherita". Caption: "Choose a pizza".
3. ✅ Set quantity to 2. Caption: "Make it two".
4. ✅ Add to cart and open it. Check 2 Margheritas. Caption: "Two pizzas in the cart".

## Cleanup

- Remove the pizzas from the cart.
```

</details>

<details>
<summary>Example <code>scenario.js</code></summary>

```js
async (page) =>
  page.presenter.scenario(async (step) => {
    const margherita = page.getByRole('article', { name: 'Margherita' });

    await step('Show the pizza cards', () => page.presenter.highlight(page.getByRole('article'), 'Pizza Planet'));
    await step(
      'Set the quantity to 2',
      () => page.presenter.click(margherita.getByRole('button', { name: 'Increase quantity' })),
      () => margherita.locator('.qty-value').filter({ hasText: /^2$/ }).waitFor(),
    );
  });
```

</details>

### Authentication

If the app needs sign-in, the agent signs in before recording, so the video shows the app, not the sign-in page:

- **Reuse your browser's sign-in.** If you're already signed in to the app in Chrome, ask the agent to reuse that
  session. The agent copies only that app's session from your browser and records in a separate, clean browser.
  Chrome asks you to allow the connection.

  ```text
  playwright-presenter: ...
  - Reuse the sign-in from my Chrome
  ```

  This needs Chrome 144+ with remote debugging switched on at `chrome://inspect/#remote-debugging`.

- **Reuse your end-to-end tests' sign-in.** When the project has Playwright tests, the agent can automatically sign in
  the same way the tests do, using a saved storage state, a setup project, or test user credentials.

### Video trimming

The skill automatically cuts pauses while the agent thinks between steps and converts the video to MP4.
When the scenario opens new tabs, the skill records each tab to its own file and joins the recordings into one video.
This requires a full installation of `ffmpeg` on `PATH`. Without it, the video remains an untrimmed WebM file.

### High density videos

By default, Playwright records videos at standard pixel density.
If you have a HiDPI (Retina) display, you can request **high density** for sharper text and UI details:

```text
playwright-presenter: make a video of ordering a pizza
- video width 960
- high density
- 30 fps
```

**Notes:**

- Recording at high density opens a real browser.
- Scrollbars may appear in the video.
- Video files are larger.

### Review the scenario before recording

You can ask an agent to show the plan before recording:

```text
playwright-presenter: ...
- show me the plan for approval
```

Choose when it stops:

- **After planning** (the default): the agent reads the app's source and writes the steps to `plan.md` without opening the app. Use this to check the scenario quickly before any browser runs.
- **After exploration**: say "approve after exploring". The agent first runs the steps on the live app without recording, then shows the checked `plan.md`.

### Attaching video to GitHub

To inline the video in a GitHub pull request, issue or comment, [upload it](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files) and put the link on its own line, with blank lines around it:

```markdown
Video evidence:

https://github.com/user-attachments/assets/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

Other text...
```

## Library

Use the `playwright-presenter` library to access the presentation APIs programmatically in your Playwright scripts.

### Install

```bash
npm i -D playwright-presenter
```

Requires Playwright 1.59+.

### Usage

```ts
import { test } from '@playwright/test';
import { Presenter } from 'playwright-presenter';

test('add a todo', async ({ page, context }) => {
  const presenter = new Presenter(context);
  await page.goto('/');
  await presenter.highlightPageHeading('Todos page');
  await presenter.fill(page.getByPlaceholder('What needs to be done?'), 'Buy milk');
  await presenter.click(page.getByRole('button', { name: 'Add' }));
  await presenter.highlight(page.getByRole('listitem'), 'New todo added');
});
```

To record a video, set `use.video` to `'on'` in `playwright.config.ts`.

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: {
    video: 'on',
  },
  // ...
});
```

Run the spec with `npx playwright test`. With `video: 'off'` (the default), the same spec runs quickly because the presenter only shows visuals while recording.

### Documentation

The full API and options are in the library reference:

- [Released](https://github.com/vitalets/playwright-presenter/blob/main/skills/playwright-presenter/references/presenter-lib.md):
  matches the released skill.
- [Dev](https://github.com/vitalets/playwright-presenter/blob/main/skills-dev/playwright-presenter/references/presenter-lib.md):
  the latest changes, not released yet.

## Feedback

If a video comes out wrong, first try to [update](#1-install-the-playwright-presenter-skill) the skill and re-run in a fresh session. If it does not help, ask your agent to investigate what went wrong, then [open an issue](https://github.com/vitalets/playwright-presenter/issues) and attach the findings and the video. For example:

```text
The video doesn't look right
Investigate why and write a short report for the playwright-presenter maintainers

<describe what's wrong>
```

Ideas, questions and success stories are welcome too 😊

## License

[MIT](LICENSE)
