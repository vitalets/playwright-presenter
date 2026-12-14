import { expect, files, screenshotBeforePress, skipVisualOnCI, test } from '../helpers.ts';

skipVisualOnCI();

// Presses: the trigger, then each file row, then Open.
test('picker-one-file: the file row is picked, and the pointer is on Open', async ({ page, open }) => {
  await open('upload');
  const todos = await files('todos.txt');
  const png = await screenshotBeforePress(page, 3, (p) =>
    p.click(page.locator('#import'), undefined, { dialog: { type: 'upload', files: todos } }),
  );
  expect(png).toMatchSnapshot('picker-one-file.png');
});

test('picker-three-files: every row is picked, and the pointer is on Open', async ({ page, open }) => {
  await open('upload');
  const images = await files('cat.png', 'dog.jpg', 'a-very-long-file-name-from-the-holiday-trip-to-the-mountains.png');
  const png = await screenshotBeforePress(page, 5, (p) =>
    p.click(page.locator('#add-images'), undefined, { dialog: { type: 'upload', files: images } }),
  );
  expect(png).toMatchSnapshot('picker-three-files.png');
});

// Presses: the trigger, then the answer.
test('alert: the message, and the pointer on OK', async ({ page, open }) => {
  await open('dialogs');
  const png = await screenshotBeforePress(page, 2, (p) =>
    p.click(page.locator('#alert'), undefined, { dialog: { type: 'alert', message: 'Saved!' } }),
  );
  expect(png).toMatchSnapshot('alert.png');
});

test('confirm: the message, and the pointer on Cancel', async ({ page, open }) => {
  await open('dialogs');
  const png = await screenshotBeforePress(page, 2, (p) =>
    p.click(page.locator('#confirm'), undefined, {
      dialog: { type: 'confirm', message: 'Delete all todos?', accept: false },
    }),
  );
  expect(png).toMatchSnapshot('confirm.png');
});

// Presses: the trigger, the text field, then OK.
test('prompt: the typed text, and the pointer on OK', async ({ page, open }) => {
  await open('dialogs');
  const png = await screenshotBeforePress(page, 3, (p) =>
    p.click(page.locator('#prompt'), undefined, {
      dialog: { type: 'prompt', message: 'New name?', accept: true, text: 'Groceries' },
    }),
  );
  expect(png).toMatchSnapshot('prompt.png');
});

test('beforeunload: the browser-like message, and the pointer on Leave', async ({ page, open }) => {
  await open('dialogs');
  const png = await screenshotBeforePress(page, 2, (p) =>
    p.click(page.locator('#leave'), undefined, { dialog: { type: 'beforeunload', accept: true } }),
  );
  expect(png).toMatchSnapshot('beforeunload.png');
});
