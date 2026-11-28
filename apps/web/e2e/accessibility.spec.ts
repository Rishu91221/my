import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// WCAG 2.2 AA target (blueprint §30). Runs axe against the public pages that carry the core
// acquisition journey. Each violation is reported with its rule id, impact and affected nodes.
const PUBLIC_ROUTES = [
  '/',
  '/services',
  '/industries',
  '/pricing',
  '/contact',
  '/enquiry',
  '/tools/estimator',
  '/tools/consultant',
  '/work',
  '/faq',
  '/portal/login',
];

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const route of PUBLIC_ROUTES) {
  test(`no serious or critical WCAG 2.2 AA violations on ${route}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const res = await page.goto(route, { waitUntil: 'networkidle' });
    expect(res?.status(), `${route} should respond`).toBeLessThan(400);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    const blocking = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    const summary = blocking.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
    expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
  });
}
