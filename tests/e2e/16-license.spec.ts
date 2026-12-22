import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
import { test, expect, openApp, createClient, licenseRecord, testToken, TEST_KEY } from './fixtures';

const HTTP_ERROR = /Failed to load resource: the server responded with a status of/;

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const activation = (page: Page) => heading(page, 'Activate GroomBook');

/** Mock /api/activate the way the real function answers. Nothing reaches Gumroad. */
async function mockActivate(page: Page) {
  await page.route('**/api/activate', async (route: Route) => {
    const body = route.request().postDataJSON() as { licenseKey: string; deviceId: string };
    if (body.licenseKey === TEST_KEY) return route.fulfill({ json: { token: await testToken(body.deviceId) } });
    if (body.licenseKey.startsWith('FULL'))
      return route.fulfill({
        status: 403,
        json: { error: 'device_limit', message: 'This key is already in use on the maximum number of devices.' },
      });
    return route.fulfill({
      status: 404,
      json: { error: 'invalid_key', message: 'That license key was not found. Check for typos.' },
    });
  });
}

async function enterKey(page: Page, key: string) {
  await page.getByLabel('License key').fill(key);
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
}

async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated', null, {
    timeout: 30_000,
    polling: 250,
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
}

const storedToken = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('gb-license') ?? '{}') as { token?: string }).token);

/** Count rows in a table of the REAL database, whatever mode the app is in. */
const realCount = (page: Page, store: string) =>
  page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('groombook');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction(name).objectStore(name).count();
          req.onsuccess = () => {
            resolve(req.result);
            open.result.close();
          };
        };
      }),
    store,
  );

async function expectAccessible(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

async function snapshot(page: Page, name: string) {
  const size = page.viewportSize()!;
  await page.screenshot({ path: `screenshots/license/${name}-${size.width}x${size.height}.png`, fullPage: true });
}

async function exportFromBlockingScreen(page: Page) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^groombook-backup-.*\.json$/);
}

test.describe('new visitor', () => {
  test.use({ licensed: false, allowedErrors: [HTTP_ERROR] });

  test('first open shows activation and the app cannot be reached by URL', async ({ page }) => {
    for (const path of ['/', '/clients', '/settings', '/backup', '/calendar']) {
      await page.goto(path);
      await expect(activation(page)).toBeVisible();
      await expect(page.locator('main#main')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(0);
    }
    await page.getByText('Where do I find my key?').click();
    await expect(page.getByText(/Gumroad library/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buy GroomBook' })).toHaveAttribute('href', 'https://example.com/buy');
    await expectAccessible(page, 'activation');
    await snapshot(page, 'activation');
  });

  test('wrong key → friendly error; right key → app opens and keeps working offline', async ({ page, context }) => {
    await mockActivate(page);
    await page.goto('/');
    await enterKey(page, 'WRONG-KEY-0000');
    await expect(page.getByTestId('license-error')).toContainText('was not found');
    await enterKey(page, TEST_KEY);
    // First run: no business profile yet
    await expect(heading(page, 'Settings')).toBeVisible();
    await expect(page.getByTestId('license-key')).toHaveText('••••-9876');

    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto('/');
    await expect(heading(page, 'Today')).toBeVisible();
    await page.reload();
    await expect(heading(page, 'Today')).toBeVisible();
    await context.setOffline(false);
  });

  test('device limit is explained', async ({ page }) => {
    await mockActivate(page);
    await page.goto('/');
    await enterKey(page, 'FULL-KEY-00000000');
    await expect(page.getByTestId('license-error')).toContainText('maximum number of devices');
    await expect(activation(page)).toBeVisible();
  });

  test('demo mode is separate, resets on reload and cannot back up', async ({ page }) => {
    test.setTimeout(120_000);
    // One real record from an earlier licensed period
    await mockActivate(page);
    await page.goto('/');
    await enterKey(page, TEST_KEY);
    await expect(heading(page, 'Settings')).toBeVisible();
    await createClient(page, { first: 'Real', last: 'Client', phone: '5550002222', pets: [] });
    await page.evaluate(() => {
      const rec = JSON.parse(localStorage.getItem('gb-license')!);
      localStorage.setItem('gb-license', JSON.stringify({ ...rec, token: null, savedAt: Date.now() + 60_000 }));
    });
    await page.goto('/');
    await expect(activation(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export backup' })).toBeVisible();

    await page.getByRole('button', { name: 'Try the demo' }).click();
    await expect(page.getByTestId('demo-banner')).toContainText('Demo mode — data resets every time you open the app');
    await openApp(page, '/clients');
    const list = page.getByTestId('client-list').locator('> li');
    await expect(list).toHaveCount(12);
    await expectAccessible(page, 'demo clients');
    await openApp(page, '/');
    await expectAccessible(page, 'demo today');
    await snapshot(page, 'demo-today');

    await createClient(page, { first: 'Demo', last: 'Only', phone: '5550003333', pets: [] });
    await openApp(page, '/clients');
    await expect(list).toHaveCount(12);

    await openApp(page, '/backup');
    await expect(page.getByRole('button', { name: 'Export full backup' })).toBeDisabled();
    await expect(page.getByTestId('import-input')).toBeDisabled();
    expect(await realCount(page, 'owners')).toBe(1);

    await page.getByTestId('demo-banner').getByRole('button', { name: 'Activate' }).click();
    await expect(activation(page)).toBeVisible();
  });
});

test.describe('token due for a re-check', () => {
  test.use({ tokenAgeDays: 31 });

  test('is refreshed silently while the app keeps working', async ({ page }) => {
    let calls = 0;
    await page.route('**/api/recheck', async (route) => {
      calls++;
      const body = route.request().postDataJSON() as { licenseKey: string };
      expect(body.licenseKey).toBe(TEST_KEY);
      await route.fulfill({ json: { token: await testToken() } });
    });
    const before = (await licenseRecord(31)).token;
    await openApp(page, '/');
    await expect(heading(page, 'Today')).toBeVisible();
    await expect.poll(() => calls).toBe(1);
    await expect.poll(async () => (await storedToken(page)) !== before).toBe(true);
    const token = (await storedToken(page))!;
    const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());
    expect(payload.recheckAfter).toBeGreaterThan(Date.now());
    await page.reload();
    await expect(heading(page, 'Today')).toBeVisible();
    expect(calls).toBe(1);
  });
});

test.describe('blocking screens', () => {
  test.use({ allowedErrors: [HTTP_ERROR] });

  test('past the grace period and offline: blocked, can export, Retry unlocks when online', async ({ page, context }) => {
    test.setTimeout(120_000);
    await page.route('**/api/recheck', async (route) => route.fulfill({ json: { token: await testToken() } }));
    await openApp(page, '/');
    await waitForServiceWorker(page);
    const expired = JSON.stringify(await licenseRecord(61, { savedAt: Date.now() + 3_600_000 }));
    await page.evaluate((v) => localStorage.setItem('gb-license', v), expired);
    await context.setOffline(true);
    await page.reload();

    await expect(heading(page, 'Connect to the internet once to confirm your license')).toBeVisible();
    await expect(page.locator('main#main')).toHaveCount(0);
    await expectAccessible(page, 'grace expired');
    await snapshot(page, 'grace-expired');
    await exportFromBlockingScreen(page);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByTestId('license-error')).toContainText('offline');

    await context.setOffline(false);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('main#main')).toBeVisible();
  });
});

test.describe('refunded license', () => {
  test.use({ revoked: true });

  test('is blocked but can still export and contact support', async ({ page }) => {
    await page.goto('/clients');
    await expect(heading(page, 'This license was refunded or cancelled')).toBeVisible();
    await expect(page.locator('main#main')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Email support' })).toHaveAttribute('href', 'mailto:support@example.com');
    await expectAccessible(page, 'revoked');
    await snapshot(page, 'revoked');
    await exportFromBlockingScreen(page);
  });
});

test('Settings shows the masked key; deactivating returns to activation', async ({ page }) => {
  await page.route('**/api/deactivate', (route) => route.fulfill({ json: { released: true } }));
  await openApp(page, '/settings');
  const details = page.getByTestId('license-details');
  await expect(page.getByTestId('license-key')).toHaveText('••••-9876');
  await expect(details).toContainText('buyer@example.com');
  await expect(details).toContainText('Test device');
  await expect(page.locator('body')).not.toContainText(TEST_KEY);

  await page.getByRole('button', { name: 'Deactivate this device' }).click();
  const dialog = page.getByRole('dialog', { name: 'Deactivate this device?' });
  await expect(dialog).toContainText('backup');
  await dialog.getByTestId('confirm-ok').click();
  await expect(activation(page)).toBeVisible();
  await page.reload();
  await expect(activation(page)).toBeVisible();
});
