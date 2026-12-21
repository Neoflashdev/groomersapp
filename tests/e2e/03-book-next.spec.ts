import { addWeeks, format } from 'date-fns';
import { test, expect, createClient, isoDate } from './fixtures';

test('completing an appointment offers "Book next" at the rebook interval', async ({ page }) => {
  await createClient(page, { first: 'Casey', last: 'Nextvisit', phone: '5550003333', pets: [{ name: 'Pepper', weight: 18, intervalWeeks: 5 }] });
  await page.getByRole('link', { name: 'Book', exact: true }).click();
  await page.getByLabel('Pepper', { exact: true }).check();
  await page.getByLabel('Time').fill('10:00');
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await page.getByRole('button', { name: 'Check in' }).click();
  await page.getByRole('button', { name: 'Add groom note for Pepper' }).click();
  await page.getByRole('button', { name: 'Save groom note' }).click();
  await page.getByRole('button', { name: 'Complete & save payment' }).click();

  const expected = addWeeks(new Date(), 5);
  await expect(page.getByTestId('book-next-date')).toHaveText(format(expected, 'MM/dd/yyyy'));
  await page.getByTestId('book-next').click();
  await expect(page.getByRole('heading', { name: 'New appointment' })).toBeVisible();
  await expect(page.getByLabel('Date')).toHaveValue(isoDate(expected));
  await expect(page.getByLabel('Time')).toHaveValue('10:00');
  await expect(page.getByLabel('Pepper', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Notes')).toHaveValue(/Last time \(Pepper\)/);
});
