import { endOfDay, endOfMonth, parseISO, startOfDay, startOfMonth, subDays } from 'date-fns';
import { test, expect, loadDemo, openApp, isoDate } from './fixtures';
import { buildDemoData, type DemoData } from '../../src/db/seed/demo';
import { formatCurrency } from '../../src/domain/format';

function expected(seed: DemoData, from: Date, to: Date) {
  const inR = (iso: string) => parseISO(iso) >= from && parseISO(iso) <= to;
  const ps = seed.payments.filter((p) => inR(p.paidAt));
  const collected = ps.reduce((s, p) => s + p.total, 0);
  const tips = ps.reduce((s, p) => s + p.tip, 0);
  const appts = seed.appointments.filter((a) => inR(a.start));
  return {
    collected,
    tips,
    revenue: collected - tips,
    grooms: appts.filter((a) => a.status === 'completed').length,
    noShows: appts.filter((a) => a.status === 'no_show').length,
    average: ps.length ? Math.round(collected / ps.length) : 0,
    count: ps.length,
  };
}

test('report totals equal the sum of seeded payments in the range', async ({ page }) => {
  await loadDemo(page);
  const now = new Date();
  const seed = buildDemoData(now);

  // Custom range: last 60 days
  const from = subDays(now, 60);
  const e = expected(seed, startOfDay(from), endOfDay(now));
  expect(e.count).toBeGreaterThan(5);
  await openApp(page, '/reports');
  await page.getByLabel('Date range').selectOption('custom');
  await page.getByLabel('From').fill(isoDate(from));
  await page.getByLabel('To').fill(isoDate(now));
  await expect(page.getByTestId('report-collected')).toHaveText(formatCurrency(e.collected));
  await expect(page.getByTestId('report-tips')).toHaveText(formatCurrency(e.tips));
  await expect(page.getByTestId('report-revenue')).toHaveText(formatCurrency(e.revenue));
  await expect(page.getByTestId('report-grooms')).toHaveText(String(e.grooms));
  await expect(page.getByTestId('report-noshows')).toHaveText(String(e.noShows));
  await expect(page.getByTestId('report-average')).toHaveText(formatCurrency(e.average));

  // This month
  const m = expected(seed, startOfMonth(now), endOfMonth(now));
  await page.getByLabel('Date range').selectOption('month');
  await expect(page.getByTestId('report-collected')).toHaveText(formatCurrency(m.collected));
  await expect(page.getByTestId('report-grooms')).toHaveText(String(m.grooms));

  // Whole seed (4+ months) via custom range
  const all = expected(seed, startOfDay(subDays(now, 200)), endOfDay(now));
  await page.getByLabel('Date range').selectOption('custom');
  await page.getByLabel('From').fill(isoDate(subDays(now, 200)));
  await page.getByLabel('To').fill(isoDate(now));
  await expect(page.getByTestId('report-collected')).toHaveText(formatCurrency(all.collected));
  expect(all.count).toBe(40);
  expect(all.grooms).toBe(40);
  expect(all.noShows).toBe(2);

  // CSV export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  const { readFileSync } = await import('node:fs');
  const csv = readFileSync((await dl.path())!, 'utf8').trim().split('\r\n');
  expect(csv[0]).toBe('Date,Client,Pets,Services,Subtotal,Discount,Tip,Total,Method,Note');
  expect(csv.length - 1).toBe(all.count);
  const sum = csv.slice(1).reduce((s, line) => {
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, ''));
    return s + Math.round(Number(cells[7]) * 100);
  }, 0);
  expect(sum).toBe(all.collected);
});
