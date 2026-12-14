import { expect, test } from '@playwright/test';

test('profile greets the signed-in user', async ({ page }) => {
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByText('Hello, Alice')).toBeVisible();
});
