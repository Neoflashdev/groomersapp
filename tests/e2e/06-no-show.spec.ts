import { test, expect, loadDemo, openApp } from './fixtures';
import { buildDemoData } from '../../src/db/seed/demo';

test('no-show increments the owner count and reverting decrements it', async ({ page }) => {
  await loadDemo(page);
  const seed = buildDemoData(new Date());
  const upcoming = seed.appointments.find((a) => a.status === 'booked' && seed.owners.find((o) => o.id === a.ownerId)!.noShowCount === 0)!;
  const owner = seed.owners.find((o) => o.id === upcoming.ownerId)!;

  await openApp(page, `/clients/${owner.id}`);
  await expect(page.getByTestId('no-show-count')).toHaveText('0');
  await openApp(page, `/appointments/${upcoming.id}`);
  await page.getByRole('button', { name: 'Mark as no-show' }).click();
  await expect(page.getByTestId('status-badge').first()).toHaveText('No-show');
  await openApp(page, `/clients/${owner.id}`);
  await expect(page.getByTestId('no-show-count')).toHaveText('1');

  await openApp(page, `/appointments/${upcoming.id}`);
  await page.getByRole('button', { name: 'Revert to booked' }).click();
  await expect(page.getByTestId('status-badge').first()).toHaveText('Booked');
  await openApp(page, `/clients/${owner.id}`);
  await expect(page.getByTestId('no-show-count')).toHaveText('0');
});
