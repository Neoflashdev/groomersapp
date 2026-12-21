import { addDays, addYears } from 'date-fns';
import { test, expect, openApp, createClient, isoDate } from './fixtures';

test('first run: empty state → owner with two pets → rabies vaccine → status chips', async ({ page }) => {
  await openApp(page, '/');
  await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add your first client' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load demo data' })).toBeVisible();

  // Phone validation rejects fewer than 10 digits
  await page.getByRole('link', { name: 'Add your first client' }).click();
  await page.getByLabel('First name').fill('Robin');
  await page.getByLabel('Mobile phone').fill('555123');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByText('Enter a 10-digit phone number')).toBeVisible();
  await page.getByLabel('Mobile phone').fill('5551234567');
  await expect(page.getByLabel('Mobile phone')).toHaveValue('(555) 123-4567');

  await createClient(page, {
    first: 'Robin',
    last: 'Testperson',
    phone: '5550001111',
    pets: [
      { name: 'Rex', weight: 30, coat: 'Double coat' },
      { name: 'Luna', weight: 12, coat: 'Long / silky' },
    ],
  });
  const rex = page.getByTestId('pet-card-Rex');
  const luna = page.getByTestId('pet-card-Luna');
  await expect(rex.getByTestId('vax-missing_rabies')).toBeVisible();
  await expect(luna.getByTestId('vax-missing_rabies')).toBeVisible();

  // Rabies valid for a year → OK
  await rex.click();
  await page.getByRole('button', { name: 'Add vaccine' }).click();
  await page.getByLabel('Vaccine', { exact: true }).selectOption('rabies');
  await page.getByLabel('Expires on').fill(isoDate(addYears(new Date(), 1)));
  await page.getByRole('button', { name: 'Save vaccine' }).click();
  await expect(page.getByTestId('pet-chips').getByTestId('vax-ok')).toBeVisible();
  await expect(page.getByTestId('vaccine-list').getByText('Valid')).toBeVisible();

  // Luna: rabies expiring in 10 days → expiring soon
  await page.getByRole('link', { name: 'Robin Testperson' }).click();
  await luna.click();
  await page.getByRole('button', { name: 'Add vaccine' }).click();
  await page.getByLabel('Expires on').fill(isoDate(addDays(new Date(), 10)));
  await page.getByRole('button', { name: 'Save vaccine' }).click();
  await expect(page.getByTestId('pet-chips').getByTestId('vax-expiring')).toBeVisible();

  await page.getByRole('link', { name: 'Robin Testperson' }).click();
  await expect(rex.getByTestId('vax-ok')).toBeVisible();
  await expect(luna.getByTestId('vax-expiring')).toBeVisible();
});
