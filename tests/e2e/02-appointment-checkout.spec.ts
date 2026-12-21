import { test, expect, createClient, drawSignature, openApp, FIXTURE_JPG, FIXTURE_JPG2, isMobile } from './fixtures';
import type { Page } from '@playwright/test';

async function calcTotal(page: Page, weight: number, coat: string, condition: string, addons: string[]): Promise<number> {
  await openApp(page, '/pricing');
  await page.getByLabel('Weight (lb)').fill(String(weight));
  await page.getByLabel('Service').selectOption({ label: 'Full groom' });
  await page.getByLabel('Coat type').selectOption({ label: coat });
  await page.getByLabel('Coat condition').selectOption({ label: condition });
  for (const a of addons) await page.getByLabel(a).check();
  const txt = await page.getByTestId('calc-total').locator('dd').textContent();
  return Number(txt!.replace(/[$,]/g, ''));
}

test('book two pets → estimate matches calculator → check in → notes, photos, acknowledgment → checkout 20% tip cash → receipt PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await createClient(page, {
    first: 'Morgan',
    last: 'Checkoutly',
    phone: '5550002222',
    pets: [
      { name: 'Rex', weight: 55, coat: 'Double coat' },
      { name: 'Luna', weight: 12, coat: 'Curly / doodle' },
    ],
  });
  await page.getByRole('link', { name: 'Book', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'New appointment' })).toBeVisible();
  await page.getByLabel('Rex', { exact: true }).check();
  await page.getByLabel('Luna', { exact: true }).check();
  await page.getByLabel('Service for Rex').selectOption({ label: 'Full groom' });
  await page.getByLabel('Service for Luna').selectOption({ label: 'Full groom' });
  await page.getByTestId('estimate-Rex').locator('..').getByLabel('Nail trim').check();
  await page.getByLabel('Coat condition for Luna').selectOption({ label: 'Light matting' });
  // Rabies warning is shown but booking is allowed
  await expect(page.getByTestId('rabies-warning')).toBeVisible();
  const estimateText = await page.getByTestId('estimate-total').textContent();
  const estimate = Number(estimateText!.replace(/[$,]/g, ''));
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(page.getByRole('button', { name: 'Check in' })).toBeVisible();
  const apptUrl = page.url();

  // Estimate equals the standalone calculator for each pet
  const rexCalc = await calcTotal(page, 55, 'Double coat (+15%)', 'Good (no matting)', ['Nail trim']);
  const lunaCalc = await calcTotal(page, 12, 'Curly / doodle (+20%)', 'Light matting', []);
  expect(estimate).toBe(rexCalc + lunaCalc);

  await page.goto(apptUrl);
  await page.getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByTestId('status-badge').first()).toHaveText('Checked in');

  // Complete is blocked until every pet has a groom note
  await expect(page.getByRole('button', { name: 'Complete & save payment' })).toBeDisabled();

  // Groom notes with before/after photos
  await page.getByRole('button', { name: 'Add groom note for Rex' }).click();
  await page.getByLabel('Style (Rex)').fill('De-shed & tidy');
  await page.getByLabel('Blade or comb (Rex)').fill('#7F');
  await page.getByTestId('before-input-Rex').setInputFiles(FIXTURE_JPG);
  await expect(page.getByRole('button', { name: 'View photo: Rex before' })).toBeVisible();
  await page.getByTestId('after-input-Rex').setInputFiles(FIXTURE_JPG2);
  await expect(page.getByRole('button', { name: 'View photo: Rex after' })).toBeVisible();
  await page.getByRole('button', { name: 'Save groom note' }).click();
  await expect(page.getByText('Groom note saved for Rex')).toBeVisible();

  await page.getByRole('button', { name: 'Add groom note for Luna' }).click();
  await page.getByLabel('Coat condition (Luna)').selectOption({ label: 'Moderate matting' });
  await page.getByTestId('before-input-Luna').setInputFiles(FIXTURE_JPG);
  await expect(page.getByRole('button', { name: 'View photo: Luna before' })).toBeVisible();
  await page.getByTestId('after-input-Luna').setInputFiles(FIXTURE_JPG2);
  await expect(page.getByRole('button', { name: 'View photo: Luna after' })).toBeVisible();
  await page.getByRole('button', { name: 'Save groom note' }).click();
  await expect(page.getByText('Groom note saved for Luna')).toBeVisible();

  // Compressed photo opens full size and is at most 1280px
  await page.getByRole('button', { name: 'View photo: Rex before' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Rex before' });
  const img = dialog.getByRole('img', { name: 'Rex before' });
  await expect(img).toBeVisible();
  const natural = await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]);
  expect(Math.max(...natural)).toBe(1280);
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Matting acknowledgment with drawn signature
  await page.getByRole('button', { name: 'Get acknowledgment' }).click();
  const ack = page.getByRole('dialog', { name: 'Get acknowledgment' });
  await ack.getByLabel('Pet', { exact: true }).selectOption({ label: 'Luna' });
  await expect(ack.getByLabel('Kind')).toHaveValue('matting');
  await expect(ack.getByLabel('Text shown to the owner')).toHaveValue(/Luna arrived with matting/);
  await ack.getByTestId('ack-photo-input').setInputFiles(FIXTURE_JPG);
  await expect(ack.getByRole('button', { name: 'View photo: Acknowledgment photo' })).toBeVisible();
  await ack.getByRole('button', { name: 'Save acknowledgment' }).click();
  await expect(ack.getByText('Owner signature is required')).toBeVisible();
  await drawSignature(page);
  await ack.getByRole('button', { name: 'Save acknowledgment' }).click();
  await expect(page.getByTestId('ack-list')).toContainText('signed by Morgan Checkoutly');

  // Checkout: lines prefilled; 20% tip; cash
  await expect(page.getByTestId('checkout-line')).toHaveCount(4); // Rex groom, Rex nails, Luna groom, Luna matting
  const subtotalCents = Math.round(estimate * 100);
  await page.getByRole('button', { name: '20%' }).click();
  const tipCents = Math.round(subtotalCents * 0.2);
  const fmt = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  await expect(page.getByTestId('checkout-tip')).toHaveText(fmt(tipCents));
  await expect(page.getByTestId('checkout-total')).toHaveText(fmt(subtotalCents + tipCents));
  await page.getByLabel('Payment method').selectOption('cash');
  await page.getByRole('button', { name: 'Complete & save payment' }).click();
  await expect(page.getByTestId('book-next-banner')).toBeVisible();
  await expect(page.getByTestId('status-badge').first()).toHaveText('Completed');
  await expect(page.getByTestId('paid-total')).toHaveText(fmt(subtotalCents + tipCents));

  // Receipt PDF downloads
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Receipt PDF' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^receipt-.*\.pdf$/);
  const path = await download.path();
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync(path!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(1000);

  // Acknowledgment PDF also downloads
  const [ackDl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ack-list').getByRole('button', { name: 'PDF' }).click()]);
  expect(ackDl.suggestedFilename()).toMatch(/^acknowledgment-luna-.*\.pdf$/);

  // Groom history on the pet profile shows the photos
  await page.getByRole('link', { name: 'Rex' }).first().click();
  await expect(page.getByTestId('groom-history')).toContainText('#7F');
  if (!isMobile(page)) await expect(page.getByTestId('groom-history').getByRole('button', { name: 'View photo: Rex after' })).toBeVisible();
});
