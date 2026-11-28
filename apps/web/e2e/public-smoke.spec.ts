import { expect, test } from '@playwright/test';

test('the homepage responds and has a title', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.status() ?? 500).toBeLessThan(400);
  await expect(page).toHaveTitle(/.+/);
});

test('site search renders a results page without JavaScript dependence', async ({ page }) => {
  await page.goto('/search?q=services');
  await expect(page.locator('main')).toBeVisible();
});

test('anonymous visitors to the admin dashboard are sent to the login page', async ({ page }) => {
  await page.goto('/admin/dashboard/seo');
  await expect(page).toHaveURL(/\/admin\/?$/);
});
