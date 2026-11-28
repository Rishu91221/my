import { expect, test } from '@playwright/test';

// Blueprint sections 22 and 24: anonymous visitors cannot open the admin dashboard, and the public
// booking and feedback pages still render. Run after `npm run build`: npx playwright test e2e/admin-guard.spec.ts

const ADMIN_ROUTES = [
  '/admin/dashboard',
  '/admin/dashboard/performance',
  '/admin/dashboard/privacy',
  '/admin/dashboard/communication',
  '/admin/dashboard/documents/retention',
  '/admin/dashboard/support',
];

for (const route of ADMIN_ROUTES) {
  test(`anonymous visitors to ${route} are sent to the login page`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/admin\/?$/);
  });
}

test('the feedback page responds and renders a heading', async ({ page }) => {
  const res = await page.goto('/feedback');
  expect(res?.status() ?? 500).toBeLessThan(400);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});

test('the booking page responds and renders a heading', async ({ page }) => {
  const res = await page.goto('/book');
  expect(res?.status() ?? 500).toBeLessThan(400);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});
