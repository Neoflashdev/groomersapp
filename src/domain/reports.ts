import { parseISO } from 'date-fns';
import type { Appointment, Payment, PaymentMethod } from '@/db/schema';

export interface ReportSummary {
  revenue: number; // service revenue after discounts (excl. tips), cents
  tips: number;
  collected: number; // revenue + tips
  grooms: number; // completed appointments in range
  payments: number;
  averageTicket: number; // collected / payments
  noShows: number;
  byMethod: Array<{ method: PaymentMethod; total: number; count: number }>;
  topServices: Array<{ name: string; count: number; total: number }>;
}

export function inRange(iso: string, from: Date, to: Date): boolean {
  const d = parseISO(iso);
  return d >= from && d <= to;
}

export function summarizeReport(
  payments: Payment[],
  appointments: Appointment[],
  from: Date,
  to: Date,
): ReportSummary {
  const ps = payments.filter((p) => !p.deletedAt && inRange(p.paidAt, from, to));
  const appts = appointments.filter((a) => !a.deletedAt && inRange(a.start, from, to));
  const tips = ps.reduce((s, p) => s + p.tip, 0);
  const collected = ps.reduce((s, p) => s + p.total, 0);
  const revenue = collected - tips;
  const methods = new Map<PaymentMethod, { total: number; count: number }>();
  const services = new Map<string, { count: number; total: number }>();
  for (const p of ps) {
    const m = methods.get(p.method) ?? { total: 0, count: 0 };
    m.total += p.total;
    m.count += 1;
    methods.set(p.method, m);
    for (const l of p.lines) {
      const s = services.get(l.serviceName) ?? { count: 0, total: 0 };
      s.count += 1;
      s.total += l.amount;
      services.set(l.serviceName, s);
    }
  }
  return {
    revenue,
    tips,
    collected,
    grooms: appts.filter((a) => a.status === 'completed').length,
    payments: ps.length,
    averageTicket: ps.length ? Math.round(collected / ps.length) : 0,
    noShows: appts.filter((a) => a.status === 'no_show').length,
    byMethod: [...methods.entries()]
      .map(([method, v]) => ({ method, ...v }))
      .sort((a, b) => b.total - a.total),
    topServices: [...services.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count || b.total - a.total)
      .slice(0, 8),
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function paymentsToCsv(
  rows: Array<{
    paidAt: string;
    date: string;
    owner: string;
    pets: string;
    services: string;
    subtotal: number;
    discount: number;
    tip: number;
    total: number;
    method: string;
    note: string;
  }>,
): string {
  const header = [
    'Date',
    'Client',
    'Pets',
    'Services',
    'Subtotal',
    'Discount',
    'Tip',
    'Total',
    'Method',
    'Note',
  ];
  const money = (c: number) => (c / 100).toFixed(2);
  const lines = rows.map((r) =>
    [
      r.date,
      r.owner,
      r.pets,
      r.services,
      money(r.subtotal),
      money(r.discount),
      money(r.tip),
      money(r.total),
      r.method,
      r.note,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...lines].join('\r\n');
}
