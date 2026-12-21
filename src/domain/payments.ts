import type { PaymentLine } from '@/db/schema';

export const TIP_PRESETS = [15, 18, 20, 25] as const;

export interface PaymentTotals {
  subtotal: number;
  discount: number; // effective discount (capped at subtotal)
  afterDiscount: number;
  tip: number;
  total: number;
}

/** All amounts in integer cents. total = sum(lines) − discount + tip, never negative. */
export function computeTotals(
  lines: Pick<PaymentLine, 'amount'>[],
  discountCents: number,
  tipCents: number,
): PaymentTotals {
  const subtotal = lines.reduce((s, l) => s + Math.round(l.amount || 0), 0);
  const positiveSubtotal = Math.max(0, subtotal);
  const discount = Math.min(Math.max(0, Math.round(discountCents || 0)), positiveSubtotal);
  const afterDiscount = positiveSubtotal - discount;
  const tip = Math.max(0, Math.round(tipCents || 0));
  return { subtotal, discount, afterDiscount, tip, total: Math.max(0, afterDiscount + tip) };
}

/** Tip as a percentage of the post-discount amount, rounded to the nearest cent. */
export function tipFromPercent(afterDiscountCents: number, percent: number): number {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.round((Math.max(0, afterDiscountCents) * percent) / 100);
}

export function sumCents(values: number[]): number {
  return values.reduce((s, v) => s + Math.round(v || 0), 0);
}
