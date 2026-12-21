import { test, expect, loadDemo, openApp, readDownload } from './fixtures';
import type { Page } from '@playwright/test';

async function exportBackup(page: Page) {
  await openApp(page, '/backup');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export full backup' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^groombook-backup-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  return { name: dl.suggestedFilename(), text: await readDownload(dl) };
}

test('backup round trip is lossless; corrupted import changes nothing', async ({ page }) => {
  test.setTimeout(120_000);
  await loadDemo(page);
  const first = await exportBackup(page);
  await expect(page.getByTestId('last-backup')).not.toHaveText('Never');
  const a = JSON.parse(first.text);
  expect(a.format).toBe('groombook-backup');
  expect(a.schemaVersion).toBe(1);
  expect(a.tables.owners).toHaveLength(12);
  expect(a.tables.pets).toHaveLength(18);
  expect(a.tables.photos.length).toBeGreaterThan(0);

  // Delete all (typed confirmation)
  await page.getByRole('button', { name: 'Delete all data' }).click();
  const dlg = page.getByRole('dialog', { name: 'Delete all data?' });
  await expect(dlg.getByTestId('confirm-ok')).toBeDisabled();
  await dlg.getByLabel('Type DELETE to confirm').fill('DELETE');
  await dlg.getByTestId('confirm-ok').click();
  await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible();

  // Import (Replace)
  await openApp(page, '/backup');
  await page.getByTestId('import-input').setInputFiles({ name: first.name, mimeType: 'application/json', buffer: Buffer.from(first.text) });
  await expect(page.getByTestId('import-preview')).toContainText('12 owners, 18 pets');
  await page.getByLabel(/Replace all/).check();
  await page.getByTestId('import-confirm').click();
  await page.getByRole('dialog', { name: 'Replace all data?' }).getByTestId('confirm-ok').click();
  await expect(page.getByText('Backup restored')).toBeVisible();

  // Export again and compare every record and photo
  const second = await exportBackup(page);
  const b = JSON.parse(second.text);
  for (const t of Object.keys(a.tables)) {
    if (t === 'settings') continue;
    const sortById = (x: Array<{ id: string }>) => [...x].sort((p, q) => p.id.localeCompare(q.id));
    expect(sortById(b.tables[t]), `table ${t}`).toEqual(sortById(a.tables[t]));
  }
  const strip = (s: Record<string, unknown>) => ({ ...s, lastBackupAt: null, updatedAt: null });
  expect(strip(b.tables.settings[0])).toEqual(strip(a.tables.settings[0]));

  // Sample shows in the UI
  const owner = a.tables.owners[0];
  await openApp(page, `/clients/${owner.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${owner.firstName} ${owner.lastName}`);

  // Corrupted file shows an error and leaves data unchanged
  await openApp(page, '/backup');
  const broken = first.text.slice(0, Math.floor(first.text.length / 2));
  await page.getByTestId('import-input').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(broken) });
  await expect(page.getByTestId('import-error')).toBeVisible();
  const foreign = JSON.stringify({ hello: 'world' });
  await page.getByTestId('import-input').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from(foreign) });
  await expect(page.getByTestId('import-error')).toContainText('not a GroomBook backup');
  const tampered = JSON.parse(first.text);
  tampered.tables.pets[0].name = 123;
  await page.getByTestId('import-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tampered)) });
  await expect(page.getByTestId('import-error')).toContainText('damaged');
  await openApp(page, '/clients');
  await expect(page.getByTestId('client-list').locator('> li')).toHaveCount(12);
});

test('merge import keeps newer records', async ({ page }) => {
  await loadDemo(page);
  const exp = await exportBackup(page);
  const data = JSON.parse(exp.text);
  const o = data.tables.owners[0];
  // Older edit in file: should NOT override
  data.tables.owners[0] = { ...o, notes: 'older note', updatedAt: '2000-01-01T00:00:00.000Z' };
  // Newer edit in file: should win
  const o2 = data.tables.owners[1];
  data.tables.owners[1] = { ...o2, firstName: 'Merged', updatedAt: '2999-01-01T00:00:00.000Z' };
  await page.getByTestId('import-input').setInputFiles({ name: 'm.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.getByTestId('import-confirm').click();
  await expect(page.getByText('Backup merged')).toBeVisible();
  await openApp(page, `/clients/${o2.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Merged ${o2.lastName}`);
  await openApp(page, `/clients/${o.id}`);
  await expect(page.getByText('older note')).toHaveCount(0);
});
