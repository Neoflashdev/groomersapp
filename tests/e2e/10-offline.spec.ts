import { test, expect, openApp, navTo, createClient } from './fixtures';

test('works fully offline after the first load', async ({ page, context }) => {
  test.setTimeout(120_000);
  await openApp(page, '/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();

  for (const tab of ['Calendar', 'Clients', 'Rebook', 'Today', 'Vaccines', 'Price calculator', 'Services & pricing', 'Reports', 'Forms', 'Backup & data', 'Settings', 'Recently deleted']) {
    await navTo(page, tab);
  }

  // Deep link served by the service worker while offline
  await page.goto('/clients/new');
  await expect(page.getByRole('heading', { name: 'New client' })).toBeVisible();

  const ownerId = await createClient(page, { first: 'Offline', last: 'Owner', phone: '5550005555', pets: [{ name: 'Nimbus', weight: 22 }] });
  await page.getByRole('link', { name: 'Book', exact: true }).click();
  await page.getByLabel('Nimbus', { exact: true }).check();
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(page.getByRole('button', { name: 'Check in' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Check in' })).toBeVisible();
  await page.goto(`/clients/${ownerId}`);
  await expect(page.getByRole('heading', { name: 'Offline Owner' })).toBeVisible();
  await expect(page.getByTestId('pet-card-Nimbus')).toBeVisible();
  await expect(page.getByRole('main').getByText('Nimbus').last()).toBeVisible();

  // Manifest and assets come from the cache
  const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json());
  expect(manifest.name).toBe('GroomBook');
  await context.setOffline(false);
});
