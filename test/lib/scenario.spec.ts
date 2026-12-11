import { runScenario } from '../../src/scenario.ts';
import { expect, test } from '../helpers.ts';

test('returns the passed steps with the messages of their actions', async () => {
  const steps = await runScenario(async (step) => {
    await step('Open the page', async () => 'Opened.');
    await step('Wait for the todos', async () => {});
  });

  expect(steps).toEqual(['1. Open the page: Opened.', '2. Wait for the todos']);
});

test('gives what the action returned to the check and to the caller', async () => {
  const tab = { url: '/about' };
  let checked: unknown;
  let returned: unknown;

  await runScenario(async (step) => {
    returned = await step(
      'Open the About page',
      async () => tab,
      async (result) => {
        checked = result;
      },
    );
  });

  expect(checked).toBe(tab);
  expect(returned).toBe(tab);
});

test('names the step whose action failed', async () => {
  const scenario = runScenario(async (step) => {
    await step('Add a todo', async () => {
      throw new Error('no visible element matches the button');
    });
  });

  await expect(scenario).rejects.toThrow('Step 1 (Add a todo), action: no visible element matches the button');
});

test('names the step whose check failed and lists the steps that passed', async () => {
  const scenario = runScenario(async (step) => {
    await step('Open the page', async () => 'Opened.');
    await step(
      'Add a todo',
      async () => 'Clicked.',
      async () => {
        throw new Error('expected 3 todos, got 2');
      },
    );
  });

  await expect(scenario).rejects.toThrow(
    'Step 2 (Add a todo), check: expected 3 todos, got 2\nPassed steps:\n1. Open the page: Opened.',
  );
});
