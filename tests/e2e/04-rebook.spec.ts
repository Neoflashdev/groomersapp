import { addDays } from 'date-fns';
import { test, expect, loadDemo, openApp } from './fixtures';
import { buildDemoData } from '../../src/db/seed/demo';
import { getRebookList } from '../../src/domain/rebook';
import { fillTemplate, parseSmsLink } from '../../src/domain/sms';

test('rebook list shows overdue pets with a correct sms: link; snooze hides until next week', async ({ page }) => {
  await loadDemo(page);
  const now = new Date();
  const seed = buildDemoData(now);
  const expected = getRebookList(seed.pets, seed.appointments, now);
  expect(expected.length).toBeGreaterThan(0);
  const top = expected[0]; // most overdue
  expect(top.daysOverdue).toBeGreaterThan(0);
  const owner = seed.owners.find((o) => o.id === top.pet.ownerId)!;

  await openApp(page, '/rebook');
  const rows = page.getByTestId('rebook-list').locator('> li');
  await expect(rows).toHaveCount(expected.length);
  // sorted by most overdue
  await expect(rows.first()).toContainText(top.pet.name);
  const row = page.getByTestId(`rebook-row-${top.pet.name}`);
  await expect(row).toContainText('overdue');

  const href = await row.getByTestId('text-reminder').getAttribute('href');
  expect(href!.startsWith(`sms:+1${owner.phone}?&body=`)).toBe(true);
  const { number, body } = parseSmsLink(href!);
  expect(number).toBe(`+1${owner.phone}`);
  expect(body).toBe(
    fillTemplate(seed.settings.reminderTemplates.rebook, {
      ownerFirstName: owner.firstName,
      petName: top.pet.name,
      weeksSince: top.weeksSince,
      groomerName: seed.settings.groomerName,
      businessName: seed.settings.businessName,
    }),
  );
  expect(body).toContain(`It's been ${top.weeksSince} weeks since ${top.pet.name}'s last groom`);
  await expect(row.getByRole('link', { name: 'Call' })).toHaveAttribute('href', `tel:+1${owner.phone}`);

  // Snooze 1 week
  await row.getByRole('button', { name: 'Snooze 1 week' }).click();
  await expect(page.getByTestId(`rebook-row-${top.pet.name}`)).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('rebook-list')).toBeVisible();
  await expect(page.getByTestId(`rebook-row-${top.pet.name}`)).toHaveCount(0);

  // Six days later still snoozed; eight days later it is back
  await page.clock.setFixedTime(addDays(now, 6));
  await page.reload();
  await expect(page.getByTestId('rebook-list')).toBeVisible();
  await expect(page.getByTestId(`rebook-row-${top.pet.name}`)).toHaveCount(0);
  await page.clock.setFixedTime(addDays(now, 8));
  await page.reload();
  await expect(page.getByTestId(`rebook-row-${top.pet.name}`)).toBeVisible();
});
