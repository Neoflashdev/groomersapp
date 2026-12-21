import { test, expect, loadDemo, openApp } from './fixtures';
import { parseSmsLink } from '../../src/domain/sms';

test('template and size band changes flow into the sms body and calculator', async ({ page }) => {
  await loadDemo(page);

  // Size band: medium starts at 25 lb instead of 20
  await openApp(page, '/pricing');
  await page.getByLabel('Weight (lb)').fill('22');
  await expect(page.getByText('Size: Medium')).toBeVisible();
  await openApp(page, '/services');
  await page.getByLabel('Medium starts at (lb)').fill('25');
  await page.getByRole('button', { name: 'Save pricing settings' }).click();
  await expect(page.getByText('Pricing settings saved')).toBeVisible();
  await openApp(page, '/pricing');
  await page.getByLabel('Weight (lb)').fill('22');
  await expect(page.getByText('Size: Small (under 25 lb)')).toBeVisible();
  await expect(page.getByTestId('calc')).toContainText('Full groom (Small)');

  // Rebook template
  await openApp(page, '/settings');
  await page.getByLabel('Rebook reminder').fill('Hey {ownerFirstName}! {petName} is due 🐶 & ready – {businessName} {unknown}');
  await expect(page.getByText('Preview: Hey Jamie! Biscuit is due 🐶 & ready – Happy Tails Grooming')).toBeVisible();
  await page.getByRole('button', { name: 'Save settings' }).first().click();
  await expect(page.getByText('Settings saved')).toBeVisible();

  await openApp(page, '/rebook');
  const first = page.getByTestId('rebook-list').locator('> li').first();
  const name = (await first.getAttribute('data-testid'))!.replace('rebook-row-', '');
  const href = await first.getByTestId('text-reminder').getAttribute('href');
  const { body } = parseSmsLink(href!);
  expect(body).toMatch(new RegExp(`^Hey \\w+! ${name} is due 🐶 & ready – Happy Tails Grooming$`));
  expect(body).not.toContain('{');
});
