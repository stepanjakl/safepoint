import { expect, test } from '@playwright/test';

test('an unknown address answers 404 and leads back to the workspace', async ({
  page,
}) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'There is no page here.' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Go to the workspace' }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});
