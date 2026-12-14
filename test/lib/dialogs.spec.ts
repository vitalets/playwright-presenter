import type { Dialog } from '../../src/index.ts';
import { Presenter } from '../../src/index.ts';
import { clickWith, disabledPresenter, expect, test } from '../helpers.ts';

test.describe('dialogs', () => {
  test.beforeEach(async ({ open }) => open('dialogs'));

  const answers: [string, string, Dialog, string][] = [
    ['alert', '#alert', { type: 'alert', message: 'Saved!' }, 'alerted'],
    ['confirm, accepted', '#confirm', { type: 'confirm', message: 'Delete all todos?', accept: true }, 'confirmed'],
    ['confirm, dismissed', '#confirm', { type: 'confirm', message: 'Delete all todos?', accept: false }, 'cancelled'],
    [
      'prompt, with text',
      '#prompt',
      { type: 'prompt', message: 'New name?', accept: true, text: 'Groceries' },
      'named: Groceries',
    ],
    ['prompt, cancelled', '#prompt', { type: 'prompt', message: 'New name?', accept: false }, 'named: null'],
  ];
  for (const [name, selector, dialog, result] of answers)
    test(`answers ${name}`, async ({ page }) => {
      await clickWith(page, selector, dialog);

      await expect(page.locator('#result')).toHaveText(result);
    });

  test('moves the mouse to the pointer on the drawn dialog, off the trigger', async ({ page }) => {
    const presenter = new Presenter(page.context(), { enabled: true, startPauseMs: 0 });
    const dialog = { type: 'confirm', message: 'Delete all todos?', accept: true } as const;

    await presenter.click(page.locator('#confirm'), undefined, { dialog });

    await expect(page.locator('#confirm:hover')).toHaveCount(0);
  });

  test('hovers the trigger once the pointer is on it, before the click', async ({ page }) => {
    const presenter = new Presenter(page.context(), { enabled: true, startPauseMs: 0 });
    const dialog = { type: 'confirm', message: 'Delete all todos?', accept: true } as const;
    await page.evaluate(() => {
      const trigger = document.querySelector('#confirm') as HTMLElement;
      trigger.addEventListener('mouseenter', () => (trigger.dataset.hoveredAt = String(performance.now())));
      trigger.addEventListener('click', () => (trigger.dataset.clickedAt = String(performance.now())), true);
    });

    await presenter.click(page.locator('#confirm'), undefined, { dialog });

    const { hoveredAt, clickedAt } = await page.locator('#confirm').evaluate((el) => ({ ...el.dataset }));
    expect(Number(clickedAt) - Number(hoveredAt)).toBeGreaterThan(1000);
  });

  test('leaves the page on an accepted beforeunload', async ({ page }) => {
    const message = await clickWith(page, '#leave', { type: 'beforeunload', accept: true });

    expect(message).toBe('Clicked, accepted the "beforeunload" dialog.');
    await expect(page).toHaveURL(/upload\.html$/);
  });

  test('stays on the page on a dismissed beforeunload', async ({ page }) => {
    await clickWith(page, '#leave', { type: 'beforeunload', accept: false });

    await expect(page).toHaveURL(/dialogs\.html$/);
  });

  test('fails and dismisses on another message', async ({ page }) => {
    const click = clickWith(page, '#confirm', { type: 'confirm', message: 'Delete it?', accept: true });

    await expect(click).rejects.toThrow(
      'click: the "confirm" dialog says "Delete all todos?", expected "Delete it?"; it was dismissed',
    );
    await expect(page.locator('#result')).toHaveText('cancelled');
  });

  test('fails on another type', async ({ page }) => {
    const click = clickWith(page, '#confirm', { type: 'alert', message: 'Delete all todos?' });

    await expect(click).rejects.toThrow('click: expected an "alert" dialog, a "confirm" one opened');
  });

  test('fails when the click opens no dialog', async ({ page, open }) => {
    await open('upload');

    const click = clickWith(page, '#nothing', { type: 'alert', message: 'Saved!' });

    await expect(click).rejects.toThrow(/click: clicking .* opened no "alert" dialog within 5s/);
  });

  const invalid: [string, unknown, string][] = [
    ['an unknown type', { type: 'modal' }, 'click: unknown dialog type "modal"'],
    ['a missing field', { type: 'confirm', message: 'Delete all todos?' }, 'click: "confirm" needs "accept"'],
    ['an extra field', { type: 'alert', message: 'Saved!', accept: true }, 'click: "alert" has no field "accept"'],
    [
      'text without accept',
      { type: 'prompt', message: 'New name?', accept: false, text: 'x' },
      'click: "text" goes only with accept: true',
    ],
  ];
  for (const [name, dialog, error] of invalid)
    test(`rejects ${name}`, async ({ page }) => {
      await expect(clickWith(page, '#alert', dialog)).rejects.toThrow(error);
    });
});

test.describe('in a scenario', () => {
  test('dismisses an undeclared dialog and fails the step', async ({ page, open }) => {
    await open('dialogs');

    const scenario = disabledPresenter(page).scenario(async (step) => {
      await step('Delete all', () => page.locator('#confirm').click());
    });

    await expect(scenario).rejects.toThrow(
      `Step 1 (Delete all), action: An unexpected "confirm" dialog opened and was dismissed: "Delete all todos?". If it's expected, declare it on the click that opens it: presenter.click(trigger, caption, { dialog: { type: 'confirm', message: "Delete all todos?", accept: true } })`,
    );
    await expect(page.locator('#result')).toHaveText('cancelled');
  });

  test('answers a declared dialog', async ({ page, open }) => {
    await open('dialogs');
    const presenter = disabledPresenter(page);

    await presenter.scenario(async (step) => {
      await step('Delete all', () =>
        presenter.click(page.locator('#confirm'), undefined, {
          dialog: { type: 'confirm', message: 'Delete all todos?', accept: true },
        }),
      );
    });

    await expect(page.locator('#result')).toHaveText('confirmed');
  });
});
