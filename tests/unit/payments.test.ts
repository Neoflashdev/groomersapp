import { computeTotals, sumCents, tipFromPercent, TIP_PRESETS } from '@/domain/payments';

describe('payments', () => {
  it('sums lines in integer cents (no float drift)', () => {
    const t = computeTotals([{ amount: 10 }, { amount: 20 }, { amount: 7001 }], 0, 0);
    expect(t.subtotal).toBe(7031);
    expect(t.total).toBe(7031);
    expect(sumCents([0.1 * 100, 0.2 * 100])).toBe(30);
  });
  it('applies discount and tip', () => {
    const t = computeTotals([{ amount: 8000 }, { amount: 1500 }], 1000, 1700);
    expect(t).toEqual({ subtotal: 9500, discount: 1000, afterDiscount: 8500, tip: 1700, total: 10200 });
  });
  it('tip presets on post-discount amount', () => {
    expect(TIP_PRESETS).toEqual([15, 18, 20, 25]);
    expect(tipFromPercent(8500, 20)).toBe(1700);
    expect(tipFromPercent(8333, 18)).toBe(1500); // 1499.94 -> 1500
    expect(tipFromPercent(8500, 0)).toBe(0);
    expect(tipFromPercent(8500, Number.NaN)).toBe(0);
    expect(tipFromPercent(-100, 20)).toBe(0);
  });
  it('is never negative', () => {
    expect(computeTotals([{ amount: 5000 }], 9000, 0).total).toBe(0);
    expect(computeTotals([{ amount: 5000 }], 9000, 0).discount).toBe(5000);
    expect(computeTotals([{ amount: -5000 }], 0, 0).total).toBe(0);
    expect(computeTotals([{ amount: 5000 }], -100, -100).total).toBe(5000);
    expect(computeTotals([], 0, 500).total).toBe(500);
  });
});
