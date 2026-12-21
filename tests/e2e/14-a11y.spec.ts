import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, loadDemo } from './fixtures';

const ROUTES = ['/', '/calendar', '/calendar?view=week', '/clients', '/clients/new', '/rebook', '/vaccines', '/pricing', '/services', '/reports', '/forms', '/backup', '/settings', '/deleted', '/more', '/appointments/new'];

async function scan(page: import('@playwright/test').Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

test('no serious or critical axe violations on main screens (empty)', async ({ page }) => {
  for (const r of ['/', '/clients', '/rebook', '/vaccines']) {
    await openApp(page, r);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await scan(page, r);
  }
});

test('no serious or critical axe violations on main screens (with data)', async ({ page }) => {
  test.setTimeout(120_000);
  await loadDemo(page);
  for (const r of ROUTES) {
    await openApp(page, r);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await scan(page, r);
  }
  // Detail screens
  await openApp(page, '/clients');
  await page.getByTestId('client-list').getByRole('link').first().click();
  await expect(page.getByTestId('owner-pets')).toBeVisible();
  await scan(page, 'owner');
  await page.getByTestId('owner-pets').getByRole('link').first().click();
  await expect(page.getByTestId('groom-history')).toBeVisible();
  await scan(page, 'pet');
  await page.getByTestId('groom-history').getByRole('link').first().click();
  await expect(page.getByTestId('book-next-banner')).toBeVisible();
  await scan(page, 'appointment');
});
