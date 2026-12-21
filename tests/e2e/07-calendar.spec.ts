import { addDays } from 'date-fns';
import { test, expect, createClient, openApp, isoDate } from './fixtures';

test('calendar day and week views show appointments; mobile visit has a Maps link', async ({ page }) => {
  await createClient(page, {
    first: 'Jordan',
    last: 'Calendarson',
    phone: '5550004444',
    street: '12 Fake Street',
    city: 'Springfield',
    state: 'IL',
    zip: '62701',
    pets: [{ name: 'Waffles', weight: 25 }],
  });
  const tomorrow = addDays(new Date(), 1);
  await page.getByRole('link', { name: 'Book', exact: true }).click();
  await page.getByLabel('Waffles', { exact: true }).check();
  await page.getByLabel('Date').fill(isoDate(tomorrow));
  await page.getByLabel('Time').fill('10:30');
  await page.getByLabel('Mobile appointment (at the client\'s address)').check();
  await expect(page.getByLabel('Street')).toHaveValue('12 Fake Street');
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(page.getByRole('button', { name: 'Check in' })).toBeVisible();

  // Day view: navigate with the next-day button
  await openApp(page, '/calendar');
  await page.getByRole('button', { name: 'Next day' }).click();
  const day = page.getByTestId('day-view');
  const appt = day.getByTestId('cal-appt').filter({ hasText: 'Waffles' });
  await expect(appt).toContainText('10:30 AM');
  await expect(appt).toContainText('Jordan Calendarson');
  await expect(appt.getByTestId('status-badge')).toHaveText('Booked');
  await expect(appt).toContainText('12 Fake Street, Springfield, IL 62701');
  await expect(appt.getByTestId('maps-link')).toHaveAttribute('href', 'https://maps.google.com/?q=12%20Fake%20Street%2C%20Springfield%2C%20IL%2062701');

  // Week view
  await page.getByRole('button', { name: 'week', exact: true }).click();
  const week = page.getByTestId('week-view');
  await expect(week.getByTestId('cal-appt').filter({ hasText: 'Waffles' })).toBeVisible();
  await expect(week.getByTestId('maps-link')).toBeVisible();

  // Tapping an empty slot opens a new appointment at that time
  await openApp(page, `/calendar?view=day&date=${isoDate(tomorrow)}`);
  await page.getByRole('link', { name: 'Add appointment at 2 PM' }).click();
  await expect(page.getByLabel('Time')).toHaveValue('14:00');
  await expect(page.getByLabel('Date')).toHaveValue(isoDate(tomorrow));
});
