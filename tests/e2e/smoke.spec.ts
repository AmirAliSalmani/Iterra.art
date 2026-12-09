import { expect, test } from '@playwright/test';

test('home responds 200 with the Iterra title', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(/Iterra/);
});
