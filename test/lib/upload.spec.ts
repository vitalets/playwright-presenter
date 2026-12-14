import { Presenter } from '../../src/index.ts';
import { clickWith, disabledPresenter, expect, files, spyOverlays, test } from '../helpers.ts';

test.describe('upload', () => {
  test.beforeEach(async ({ open }) => open('upload'));

  test('sets the file on the chooser the click opens', async ({ page }) => {
    const [todos = ''] = await files('todos.txt');

    const message = await clickWith(page, '#import', { type: 'upload', files: todos });

    expect(message).toBe('Clicked, uploaded todos.txt.');
    await expect(page.locator('#result li')).toHaveText(['import-input: todos.txt']);
  });

  test('sets several files', async ({ page }) => {
    const images = await files('cat.png', 'dog.jpg');

    const message = await clickWith(page, '#add-images', { type: 'upload', files: images });

    expect(message).toBe('Clicked, uploaded 2 files.');
    await expect(page.locator('#result li')).toHaveText(['images-input: cat.png, dog.jpg']);
  });

  test('fails when the click opens no chooser', async ({ page }) => {
    const [todos = ''] = await files('todos.txt');

    const click = clickWith(page, '#nothing', { type: 'upload', files: todos });

    await expect(click).rejects.toThrow(/click: clicking .* opened no file chooser within 5s/);
  });

  test('fails on several files for a single-file chooser', async ({ page }) => {
    const todos = await files('home.txt', 'work.txt');

    const click = clickWith(page, '#import', { type: 'upload', files: todos });

    await expect(click).rejects.toThrow('click: the file chooser takes one file, got 2');
  });

  test('fails on a relative path', async ({ page }) => {
    const click = clickWith(page, '#import', { type: 'upload', files: 'todos.txt' });

    await expect(click).rejects.toThrow('click: file paths must be absolute, got "todos.txt"');
  });

  test('moves the mouse off the page once the chooser opens, so nothing shows hover', async ({ page }) => {
    const [todos = ''] = await files('todos.txt');
    const presenter = new Presenter(page.context(), { enabled: true, startPauseMs: 0 });
    // Like a menu item that closes on click: whatever was behind it is now under the mouse.
    await page.locator('#import').evaluate((button) => button.addEventListener('click', () => button.remove()));
    const click = presenter.click(page.locator('#import'), undefined, { dialog: { type: 'upload', files: todos } });
    await expect(page.locator('#import')).toHaveCount(0, { timeout: 10_000 });

    await expect(page.locator(':hover')).toHaveCount(0);
    await expect(page.locator('#result li')).toHaveCount(0);
    await click;
    await expect(page.locator(':hover')).toHaveCount(0);
  });

  test('shows the picker with the file name and Open', async ({ page }) => {
    const spy = spyOverlays(page);
    const [todos = ''] = await files('todos.txt');
    const presenter = new Presenter(page.context(), { enabled: true, startPauseMs: 0 });

    await presenter.click(page.locator('#import'), undefined, { dialog: { type: 'upload', files: todos } });

    await expect(page.locator('#result li')).toHaveText(['import-input: todos.txt']);
    const picker = spy.shown.find((html) => html.includes('Choose a file'));
    expect(picker).toContain('todos.txt');
    expect(picker).toContain('Open');
  });
});

test.describe('in a scenario', () => {
  test('fails the step that opens an undeclared file chooser', async ({ page, open }) => {
    await open('upload');

    const scenario = disabledPresenter(page).scenario(async (step) => {
      await step('Import todos', () => page.locator('#import').click());
    });

    await expect(scenario).rejects.toThrow(
      "Step 1 (Import todos), action: A file chooser opened. Declare it on the click that opens it: presenter.click(trigger, caption, { dialog: { type: 'upload', files } })",
    );
  });

  test('puts aside the listeners added before it, and gives them back when it ends', async ({ page, open }) => {
    await open('upload');
    const choosers: unknown[] = [];
    page.on('filechooser', (chooser) => choosers.push(chooser));

    const scenario = disabledPresenter(page).scenario(async (step) => {
      await step('Import todos', () => page.locator('#import').click());
    });
    await expect(scenario).rejects.toThrow('A file chooser opened');
    expect(choosers).toHaveLength(0);

    await page.locator('#import').click();
    await expect.poll(() => choosers.length).toBe(1);
  });
});
