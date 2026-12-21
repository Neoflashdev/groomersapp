import { useMemo, useState } from 'react';
import { endOfDay, endOfMonth, endOfWeek, parseISO, startOfDay, startOfMonth, startOfWeek, subMonths } from 'date-fns';
import { Download } from 'lucide-react';
import { useAppointments, useOwners, usePayments, usePets } from '@/hooks/data';
import { inRange, paymentsToCsv, summarizeReport } from '@/domain/reports';
import { computeTotals } from '@/domain/payments';
import { formatCurrency, formatDate, fullName, toISODate } from '@/domain/format';
import { downloadBlob } from '@/lib/storage';
import { Button, Card, PageHeader, SectionTitle, Select, Stat, TextInput } from '@/components/ui';
import { METHOD_LABELS } from '@/features/appointments/Checkout';

type RangeKey = 'week' | 'month' | 'last_month' | 'custom';

export function rangeFor(key: RangeKey, now: Date, from: string, to: string): [Date, Date] {
  switch (key) {
    case 'week':
      return [startOfWeek(now), endOfWeek(now)];
    case 'month':
      return [startOfMonth(now), endOfMonth(now)];
    case 'last_month': {
      const m = subMonths(now, 1);
      return [startOfMonth(m), endOfMonth(m)];
    }
    case 'custom':
      return [startOfDay(parseISO(from)), endOfDay(parseISO(to))];
  }
}

export function Reports() {
  const payments = usePayments();
  const appts = useAppointments();
  const owners = useOwners();
  const pets = usePets();
  const now = new Date();
  const [key, setKey] = useState<RangeKey>('month');
  const [from, setFrom] = useState(toISODate(startOfMonth(now)));
  const [to, setTo] = useState(toISODate(now));
  const [start, end] = rangeFor(key, now, from, to);
  const valid = !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end;

  const r = useMemo(() => summarizeReport(payments ?? [], appts ?? [], start, end), [payments, appts, start, end]);
  if (!payments || !appts || !owners || !pets) return null;

  const exportCsv = () => {
    const rows = payments
      .filter((p) => inRange(p.paidAt, start, end))
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt))
      .map((p) => {
        const a = appts.find((x) => x.id === p.appointmentId);
        const o = owners.find((x) => x.id === a?.ownerId);
        const t = computeTotals(p.lines, p.discount, p.tip);
        return {
          paidAt: p.paidAt,
          date: formatDate(p.paidAt),
          owner: fullName(o),
          pets: (a?.petIds ?? []).map((id) => pets.find((x) => x.id === id)?.name ?? '').join('; '),
          services: p.lines.map((l) => l.serviceName).join('; '),
          subtotal: t.subtotal,
          discount: p.discount,
          tip: p.tip,
          total: p.total,
          method: METHOD_LABELS[p.method],
          note: p.note,
        };
      });
    downloadBlob(new Blob([paymentsToCsv(rows)], { type: 'text/csv;charset=utf-8' }), `payments-${toISODate(start)}-to-${toISODate(end)}.csv`);
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        actions={
          <Button onClick={exportCsv} disabled={!valid}>
            <Download size={18} aria-hidden="true" /> Export CSV
          </Button>
        }
      />
      <Card className="mb-4 grid gap-4 sm:grid-cols-3">
        <Select label="Date range" id="report-range" value={key} onChange={(e) => setKey(e.target.value as RangeKey)}>
          <option value="week">This week</option>
          <option value="month">This month</option>
          <option value="last_month">Last month</option>
          <option value="custom">Custom</option>
        </Select>
        {key === 'custom' && (
          <>
            <TextInput id="report-from" label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <TextInput id="report-to" label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </>
        )}
        <p className="text-slate-600 dark:text-slate-400 sm:col-span-3" data-testid="report-range-label">
          {valid ? `${formatDate(start)} – ${formatDate(end)}` : 'Choose a valid date range.'}
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Revenue (excl. tips)" value={formatCurrency(r.revenue)} testId="report-revenue" />
        <Stat label="Tips" value={formatCurrency(r.tips)} testId="report-tips" />
        <Stat label="Total collected" value={formatCurrency(r.collected)} testId="report-collected" />
        <Stat label="Grooms" value={r.grooms} testId="report-grooms" />
        <Stat label="Average ticket" value={formatCurrency(r.averageTicket)} testId="report-average" />
        <Stat label="No-shows" value={r.noShows} testId="report-noshows" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <SectionTitle>By payment method</SectionTitle>
          <Card>
            {r.byMethod.length === 0 ? (
              <p className="text-slate-600 dark:text-slate-400">No payments in this range.</p>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="text-sm text-slate-600 dark:text-slate-400">
                    <th className="py-1 font-medium">Method</th>
                    <th className="py-1 font-medium text-right">Payments</th>
                    <th className="py-1 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {r.byMethod.map((m) => (
                    <tr key={m.method} className="border-t border-slate-200 dark:border-slate-700">
                      <td className="py-2">{METHOD_LABELS[m.method]}</td>
                      <td className="py-2 text-right tabular-nums">{m.count}</td>
                      <td className="py-2 text-right tabular-nums">{formatCurrency(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </section>
        <section>
          <SectionTitle>Top services</SectionTitle>
          <Card>
            {r.topServices.length === 0 ? (
              <p className="text-slate-600 dark:text-slate-400">No services in this range.</p>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="text-sm text-slate-600 dark:text-slate-400">
                    <th className="py-1 font-medium">Service</th>
                    <th className="py-1 font-medium text-right">Count</th>
                    <th className="py-1 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {r.topServices.map((s) => (
                    <tr key={s.name} className="border-t border-slate-200 dark:border-slate-700">
                      <td className="py-2">{s.name}</td>
                      <td className="py-2 text-right tabular-nums">{s.count}</td>
                      <td className="py-2 text-right tabular-nums">{formatCurrency(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}
