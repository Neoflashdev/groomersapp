import { test, expect, openApp } from './fixtures';

test('manifest is valid and the service worker is active', async ({ page, request }) => {
  await openApp(page, '/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.name).toBe('GroomBook');
  expect(m.short_name).toBe('GroomBook');
  expect(m.display).toBe('standalone');
  expect(m.start_url).toBe('/');
  expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  const sizes = m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}:${i.purpose ?? 'any'}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  // `ready` resolves while the worker may still be "activating"; wait for the final state.
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.ready).active?.state === 'activated',
    null,
    { timeout: 30_000, polling: 250 },
  );
  await openApp(page, '/settings');
  await expect(page.getByTestId('app-version')).toHaveText('1.0.0');
});
