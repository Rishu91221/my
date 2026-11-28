import { expect, test } from '@playwright/test';

/**
 * Basic structural accessibility checks on the public pages. These are not a full WCAG audit. They catch
 * the common failures that are cheap to detect: a missing document language, no heading, images without
 * alt text, and buttons or links with no accessible name.
 */
const PAGES = ['/', '/services', '/about', '/contact', '/pricing', '/faq', '/book'];

for (const path of PAGES) {
  test(`structure: ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status() ?? 500).toBeLessThan(400);

    await expect(page.locator('html')).toHaveAttribute('lang', /.+/);
    expect(await page.locator('h1').count()).toBeGreaterThanOrEqual(1);
    expect(await page.locator('img:not([alt])').count()).toBe(0);

    const unnamed = await page.locator('button:visible, a[href]:visible').evaluateAll(
      (els) =>
        els.filter(
          (el) =>
            !(el.textContent ?? '').trim() &&
            !el.getAttribute('aria-label') &&
            !el.getAttribute('aria-labelledby') &&
            !el.querySelector('img[alt]'),
        ).length,
    );
    expect(unnamed).toBe(0);
  });
}
