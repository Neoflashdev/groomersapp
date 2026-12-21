import { test, expect, openApp, loadDemo } from './fixtures';
import type { Page } from '@playwright/test';

/** Desktop project covers the required 360x800 and 1440x900; the mobile project adds 390x844 and 768x1024. */
const SIZES: Record<string, Array<{ w: number; h: number }>> = {
  'desktop-chromium': [{ w: 360, h: 800 }, { w: 1440, h: 900 }],
  'mobile-pixel7': [{ w: 390, h: 844 }, { w: 768, h: 1024 }],
};

async function screens(page: Page): Promise<Array<[string, string]>> {
  await openApp(page, '/clients');
  await page.getByTestId('client-list').getByRole('link').first().click();
  await expect(page.getByTestId('owner-pets')).toBeVisible();
  const owner = page.url().replace(/^https?:\/\/[^/]+/, '');
  await page.getByTestId('owner-pets').getByRole('link').first().click();
  await expect(page.getByTestId('groom-history')).toBeVisible();
  const pet = page.url().replace(/^https?:\/\/[^/]+/, '');
  await page.getByTestId('groom-history').getByRole('link').first().click();
  await expect(page.getByTestId('book-next-banner')).toBeVisible();
  const appt = page.url().replace(/^https?:\/\/[^/]+/, '');
  return [
    ['today', '/'],
    ['calendar-day', '/calendar'],
    ['calendar-week', '/calendar?view=week'],
    ['clients', '/clients'],
    ['owner-detail', owner],
    ['pet-profile', pet],
    ['appointment-new', `/appointments/new?${new URLSearchParams({ ownerId: owner.split('/')[2], petIds: pet.split('/')[2] })}`],
    ['appointment-detail', appt],
    ['rebook', '/rebook'],
    ['vaccines', '/vaccines'],
    ['pricing', '/pricing'],
    ['services', '/services'],
    ['reports', '/reports'],
    ['forms', '/forms'],
    ['backup', '/backup'],
    ['settings', '/settings'],
    ['recently-deleted', '/deleted'],
    ['more', '/more'],
  ];
}

test('every main screen fits without horizontal scroll', async ({ page }, info) => {
  test.setTimeout(180_000);
  await loadDemo(page);
  const list = await screens(page);
  for (const size of SIZES[info.project.name] ?? []) {
    await page.setViewportSize({ width: size.w, height: size.h });
    for (const [name, path] of list) {
      await openApp(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${name} at ${size.w}x${size.h} has horizontal scroll`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `screenshots/${size.w}x${size.h}/${name}.png`, fullPage: true });
    }
  }
});
