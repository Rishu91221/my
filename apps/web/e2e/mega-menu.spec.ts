import { test, expect } from '@playwright/test';

// Browser checks for the header mega-menu and mobile layout (blueprint sections 2 and 25).
// Run after `npm run build`: npx playwright test

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Main navigation' });

test.describe('Mega menu (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'The desktop nav is hidden below the lg breakpoint');

  test('opens on click and closes on Escape', async ({ page }) => {
    await page.goto('/');
    const trigger = nav(page).getByRole('button', { name: /^services/i });
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('ArrowDown moves focus into the open panel', async ({ page }) => {
    await page.goto('/');
    const trigger = nav(page).getByRole('button', { name: /^services/i });
    await trigger.click();
    await page.keyboard.press('ArrowDown');
    await expect(nav(page).getByRole('link', { name: 'Web Development' })).toBeFocused();
  });

  test('a panel link navigates to its service page', async ({ page }) => {
    await page.goto('/');
    await nav(page).getByRole('button', { name: /^services/i }).click();
    await nav(page).getByRole('link', { name: 'Web Development' }).click();
    await expect(page).toHaveURL(/\/services\/web-development$/);
  });
});

test.describe('Layout', () => {
  test('the header search link opens /search', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Search the site' }).first().click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole('heading', { name: 'Search the site' })).toBeVisible();
  });

  test('no horizontal page scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
