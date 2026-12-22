import { test as base, expect, type Page, type Download } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { newPayload, signToken, DAY_MS } from '../../src/license/token';

export const TEST_KEY = 'TEST0000-AAAA1111-BBBB2222-CCCC9876';
export const TEST_DEVICE = '123e4567-e89b-42d3-a456-426614174000';

/** A token signed with this run's throwaway key; `ageDays` is how long ago it was issued. */
export function testToken(deviceId = TEST_DEVICE, ageDays = 0): Promise<string> {
  const payload = newPayload('e2e', deviceId, 'buyer@example.com', Date.now() - ageDays * DAY_MS);
  return signToken(payload, JSON.parse(process.env.E2E_LICENSE_PRIVATE!) as JsonWebKey);
}

export async function licenseRecord(ageDays = 0, extra: Record<string, unknown> = {}) {
  return {
    id: 'license',
    deviceId: TEST_DEVICE,
    deviceLabel: 'Test device',
    token: await testToken(TEST_DEVICE, ageDays),
    licenseKey: TEST_KEY,
    lastSeenAt: 0,
    lastCheckAt: Date.now() - ageDays * DAY_MS,
    revoked: false,
    savedAt: 1,
    ...extra,
  };
}

export interface LicenseOptions {
  /** Start on an activated device (default). */
  licensed: boolean;
  tokenAgeDays: number;
  revoked: boolean;
  /** Console errors a test expects, such as the browser logging a mocked 403. */
  allowedErrors: RegExp[];
}

/**
 * Shared fixture: every test fails if the page logs console.error or throws.
 */
export const test = base.extend<LicenseOptions & { errors: string[]; activation: void }>({
  licensed: [true, { option: true }],
  tokenAgeDays: [0, { option: true }],
  revoked: [false, { option: true }],
  allowedErrors: [[], { option: true }],
  activation: [
    async ({ page, licensed, tokenAgeDays, revoked }, use) => {
      if (licensed) {
        const record = JSON.stringify(await licenseRecord(tokenAgeDays, { revoked }));
        // Only on the first load, so later changes made by the app are kept.
        await page.addInitScript((value) => {
          if (localStorage.getItem('gb-e2e-seeded')) return;
          localStorage.setItem('gb-e2e-seeded', '1');
          localStorage.setItem('gb-license', value);
        }, record);
      }
      await use();
    },
    { auto: true },
  ],
  errors: [
    async ({ page, allowedErrors }, use) => {
      const errors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !allowedErrors.some((r) => r.test(msg.text())))
          errors.push(`console.error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      await use(errors);
      expect(errors, 'No console errors during the test').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function openApp(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.locator('main#main')).toBeVisible();
}

export function isMobile(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1000) < 768;
}

/** Navigate using the visible app navigation (bottom tabs on phones, sidebar on desktop). */
export async function navTo(page: Page, label: string) {
  const main = ['Today', 'Calendar', 'Clients', 'Rebook'];
  if (isMobile(page)) {
    if (main.includes(label)) {
      await page.getByRole('navigation', { name: 'Tabs' }).getByRole('link', { name: label, exact: true }).click();
    } else {
      await page.getByRole('navigation', { name: 'Tabs' }).getByRole('link', { name: 'More', exact: true }).click();
      await page.getByRole('main').getByRole('link', { name: label, exact: true }).click();
    }
  } else {
    await page.getByRole('complementary', { name: 'Main navigation' }).getByRole('link', { name: label, exact: true }).click();
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

export async function loadDemo(page: Page) {
  await openApp(page, '/backup');
  await page.getByRole('button', { name: 'Load demo data' }).click();
  const ok = page.getByTestId('confirm-ok');
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await expect(page.getByText('Demo data loaded')).toBeVisible();
}

export async function readDownload(d: Download): Promise<string> {
  const p = await d.path();
  return readFileSync(p!, 'utf8');
}

export const FIXTURE_JPG = 'tests/fixtures/dog.png';
export const FIXTURE_JPG2 = 'tests/fixtures/dog2.png';

export interface PetInput {
  name: string;
  weight?: number;
  coat?: string; // coat type label
  intervalWeeks?: number;
}

/** Create an owner and pets through the UI. Returns the owner id. */
export async function createClient(
  page: Page,
  o: { first: string; last: string; phone: string; street?: string; city?: string; state?: string; zip?: string; pets: PetInput[] },
): Promise<string> {
  await openApp(page, '/clients/new');
  await page.getByLabel('First name').fill(o.first);
  await page.getByLabel('Last name').fill(o.last);
  await page.getByLabel('Mobile phone').fill(o.phone);
  if (o.street) await page.getByLabel('Street').fill(o.street);
  if (o.city) await page.getByLabel('City').fill(o.city);
  if (o.state) await page.getByLabel('State').fill(o.state);
  if (o.zip) await page.getByLabel('ZIP').fill(o.zip);
  if (o.pets.length) {
    await page.getByRole('button', { name: 'Save and add pet' }).click();
    for (let i = 0; i < o.pets.length; i++) {
      const p = o.pets[i];
      await expect(page.getByRole('heading', { name: 'New pet' })).toBeVisible();
      await page.getByLabel('Name', { exact: true }).fill(p.name);
      if (p.weight !== undefined) await page.getByLabel('Weight (lb)').fill(String(p.weight));
      if (p.coat) await page.getByLabel('Coat type').selectOption({ label: p.coat });
      if (p.intervalWeeks) await page.getByLabel('Rebook every (weeks)').fill(String(p.intervalWeeks));
      if (i < o.pets.length - 1) {
        await page.getByRole('button', { name: 'Save and add another' }).click();
        await expect(page.getByLabel('Name', { exact: true })).toHaveValue('');
      } else {
        await page.getByRole('button', { name: 'Save pet' }).click();
      }
    }
  } else {
    await page.getByRole('button', { name: 'Save client' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: `${o.first} ${o.last}` })).toBeVisible();
  return page.url().split('/clients/')[1];
}

/** Draw a squiggle on the signature pad. */
export async function drawSignature(page: Page) {
  const pad = page.getByTestId('signature-pad');
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(box.x + 20 + i * 15, box.y + box.height / 2 + (i % 2 ? -20 : 20), { steps: 2 });
  }
  await page.mouse.up();
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
