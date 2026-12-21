import { test, expect, createClient, openApp } from './fixtures';

test('soft delete and restore from Recently deleted', async ({ page }) => {
  const ownerId = await createClient(page, { first: 'Dana', last: 'Deletesworth', phone: '5550006666', pets: [{ name: 'Ziggy' }, { name: 'Pickles' }] });

  // Delete one pet
  await page.getByTestId('pet-card-Ziggy').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dana Deletesworth' })).toBeVisible();
  await expect(page.getByTestId('pet-card-Ziggy')).toHaveCount(0);

  await openApp(page, '/deleted');
  const list = page.getByTestId('deleted-list');
  await expect(list).toContainText('Ziggy (Dana Deletesworth)');
  await list.locator('li', { hasText: 'Ziggy' }).getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Nothing deleted')).toBeVisible();
  await openApp(page, `/clients/${ownerId}`);
  await expect(page.getByTestId('pet-card-Ziggy')).toBeVisible();

  // Delete owner together with pets
  await page.getByRole('button', { name: 'Delete client' }).click();
  await page.getByTestId('delete-owner-and-pets').click();
  await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible();
  await openApp(page, '/deleted');
  await expect(page.getByTestId('deleted-list').locator('> li')).toHaveCount(3);
  for (const label of ['Dana Deletesworth', 'Ziggy', 'Pickles']) {
    await page.getByTestId('deleted-list').locator('li', { hasText: label }).first().getByRole('button', { name: 'Restore' }).click();
  }
  await expect(page.getByText('Nothing deleted')).toBeVisible();
  await openApp(page, '/clients');
  await expect(page.getByTestId('client-list')).toContainText('Dana Deletesworth');

  // Permanent delete
  await openApp(page, `/clients/${ownerId}`);
  await page.getByTestId('pet-card-Pickles').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await openApp(page, '/deleted');
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByText('Nothing deleted')).toBeVisible();
});
