import { test, expect, loadDemo, openApp } from './fixtures';
import { buildDemoData } from '../../src/db/seed/demo';
import { petVaccineSummary } from '../../src/domain/vaccines';

test('vaccines screen lists expired, expiring and missing-rabies pets', async ({ page }) => {
  await loadDemo(page);
  const now = new Date();
  const seed = buildDemoData(now);
  const byStatus: Record<string, string[]> = { expired: [], expiring: [], missing_rabies: [] };
  for (const p of seed.pets) {
    const s = petVaccineSummary(seed.vaccines.filter((v) => v.petId === p.id), now, seed.settings.vaccineAlertDays);
    if (s.status !== 'ok') byStatus[s.status].push(p.name);
  }
  // demo data covers all statuses
  for (const k of Object.keys(byStatus)) expect(byStatus[k].length, k).toBeGreaterThan(0);

  await openApp(page, '/vaccines');
  for (const [status, names] of Object.entries(byStatus)) {
    const group = page.getByTestId(`vax-group-${status}`);
    await expect(group.locator('li[data-testid^="vax-row-"]')).toHaveCount(names.length);
    for (const n of names) await expect(group.getByTestId(`vax-row-${n}`)).toBeVisible();
  }
  // pets with valid vaccines are not listed
  const ok = seed.pets.filter((p) => !Object.values(byStatus).flat().includes(p.name));
  for (const p of ok) await expect(page.getByTestId(`vax-row-${p.name}`)).toHaveCount(0);

  // one-tap certificate request text
  const first = byStatus.expired[0];
  const href = await page.getByTestId(`vax-row-${first}`).getByTestId('vax-text').getAttribute('href');
  expect(decodeURIComponent(href!.split('body=')[1])).toContain(`${first}'s rabies certificate`);

  // Today counter matches
  await openApp(page, '/');
  await expect(page.getByTestId('count-vaccines')).toHaveText(String(Object.values(byStatus).flat().length));
});
