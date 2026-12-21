import { calculatePrice, roundCents, servicePrice, sizeBandFor, sizeBandRangeLabel, surchargeAmount, type PricingSettings } from '@/domain/pricing';
import { defaultSettings } from '@/domain/defaults';

const settings: PricingSettings = defaultSettings('2026-01-01T00:00:00Z', 'UTC');
const full = { name: 'Full groom', priceBySize: { small: 6000, medium: 7500, large: 9000, xl: 11000 }, flatPrice: null };
const flat = { name: 'Bath', priceBySize: null, flatPrice: 4000 };
const nails = { name: 'Nail grind', priceBySize: null, flatPrice: 1500 };
const teeth = { name: 'Teeth', priceBySize: { small: 1000, medium: 1200, large: 1400, xl: 1600 }, flatPrice: null };

describe('size bands', () => {
  it.each([
    [0, 'small'], [19.9, 'small'], [20, 'medium'], [49.9, 'medium'], [50, 'large'],
    [89.9, 'large'], [90, 'xl'], [150, 'xl'],
  ] as const)('%s lb -> %s', (w, band) => {
    expect(sizeBandFor(w, settings.sizeBands)).toBe(band);
  });
  it('respects edited thresholds', () => {
    expect(sizeBandFor(20, { smallMax: 25, mediumMax: 50, largeMax: 90 })).toBe('small');
  });
  it('labels ranges', () => {
    expect(sizeBandRangeLabel('small', settings.sizeBands)).toBe('under 20 lb');
    expect(sizeBandRangeLabel('medium', settings.sizeBands)).toBe('20–49 lb');
    expect(sizeBandRangeLabel('large', settings.sizeBands)).toBe('50–89 lb');
    expect(sizeBandRangeLabel('xl', settings.sizeBands)).toBe('90+ lb');
  });
});

describe('service price', () => {
  it('uses size price or flat price', () => {
    expect(servicePrice(full, 'large')).toBe(9000);
    expect(servicePrice(flat, 'xl')).toBe(4000);
    expect(servicePrice({ priceBySize: null, flatPrice: null }, 'small')).toBe(0);
  });
});

describe('calculatePrice', () => {
  it('base by weight for every boundary', () => {
    const cases: Array<[number, number]> = [[19.9, 6000], [20, 7500], [49.9, 7500], [50, 9000], [89.9, 9000], [90, 11000]];
    for (const [w, base] of cases) {
      const r = calculatePrice({ weightLb: w, coatTypeId: 'short', condition: 'good', baseService: full, addons: [] }, settings);
      expect(r.base).toBe(base);
      expect(r.total).toBe(base);
    }
  });
  it('uses size band when weight unknown, defaulting to small', () => {
    expect(calculatePrice({ sizeBand: 'xl', condition: 'good', baseService: full, addons: [] }, settings).base).toBe(11000);
    expect(calculatePrice({ weightLb: null, condition: 'good', baseService: full, addons: [] }, settings).sizeBand).toBe('small');
  });
  it.each(settings.coatTypes.map((c) => [c.id, c.percent] as const))('coat %s adds %s%%', (id, pct) => {
    const r = calculatePrice({ weightLb: 30, coatTypeId: id, condition: 'good', baseService: full, addons: [] }, { ...settings, roundTo: 0 });
    expect(r.coatPercent).toBe(pct);
    expect(r.coatAdj).toBe(Math.round((7500 * pct) / 100));
  });
  it('unknown coat type adds nothing', () => {
    const r = calculatePrice({ weightLb: 30, coatTypeId: 'nope', condition: 'good', baseService: full, addons: [] }, settings);
    expect(r.coatAdj).toBe(0);
    expect(r.coatTypeName).toBe('Not set');
  });
  it('matting flat ($) mode for each level', () => {
    const s: PricingSettings = { ...settings, roundTo: 0, mattingSurcharges: {
      light_matting: { mode: 'flat', value: 1000 }, moderate_matting: { mode: 'flat', value: 2000 }, severe_matting: { mode: 'flat', value: 3000 } } };
    const m = (c: 'good' | 'light_matting' | 'moderate_matting' | 'severe_matting') =>
      calculatePrice({ weightLb: 10, coatTypeId: 'short', condition: c, baseService: full, addons: [] }, s).matting;
    expect(m('good')).toBe(0);
    expect(m('light_matting')).toBe(1000);
    expect(m('moderate_matting')).toBe(2000);
    expect(m('severe_matting')).toBe(3000);
  });
  it('matting percent (%) mode for each level, as % of base', () => {
    const s: PricingSettings = { ...settings, roundTo: 0, mattingSurcharges: {
      light_matting: { mode: 'percent', value: 10 }, moderate_matting: { mode: 'percent', value: 25 }, severe_matting: { mode: 'percent', value: 50 } } };
    const r = (c: 'light_matting' | 'moderate_matting' | 'severe_matting') =>
      calculatePrice({ weightLb: 10, coatTypeId: 'double', condition: c, baseService: full, addons: [] }, s);
    expect(r('light_matting').matting).toBe(600);
    expect(r('moderate_matting').matting).toBe(1500);
    expect(r('severe_matting').matting).toBe(3000);
    expect(r('severe_matting').mattingLabel).toContain('50% of base');
  });
  it('adds add-ons (flat and size-based)', () => {
    const r = calculatePrice({ weightLb: 60, coatTypeId: 'short', condition: 'good', baseService: full, addons: [nails, teeth] }, settings);
    expect(r.addons).toEqual([{ name: 'Nail grind', amount: 1500 }, { name: 'Teeth', amount: 1400 }]);
    expect(r.addonsTotal).toBe(2900);
    expect(r.total).toBe(11900);
  });
  it('works with only add-ons and no base service', () => {
    const r = calculatePrice({ weightLb: 5, condition: 'good', baseService: null, addons: [nails] }, settings);
    expect(r.base).toBe(0);
    expect(r.baseName).toBe('No base service');
    expect(r.total).toBe(1500);
  });
  it('full example: traceable breakdown', () => {
    // medium 7500, curly +20% = 1500, moderate flat 2500, nails 1500 => 13000
    const r = calculatePrice({ weightLb: 35, coatTypeId: 'curly', condition: 'moderate_matting', baseService: full, addons: [nails] }, settings);
    expect([r.base, r.coatAdj, r.matting, r.addonsTotal, r.subtotal, r.total]).toEqual([7500, 1500, 2500, 1500, 13000, 13000]);
    expect(r.rounding).toBe(0);
  });
});

describe('rounding', () => {
  it('round to 0 (cents), 1 and 5 dollars', () => {
    expect(roundCents(12345, 0)).toBe(12345);
    expect(roundCents(12345, 1)).toBe(12300);
    expect(roundCents(12350, 1)).toBe(12400);
    expect(roundCents(12249, 5)).toBe(12000);
    expect(roundCents(12250, 5)).toBe(12500);
  });
  it('rounding shows in breakdown', () => {
    const odd = { name: 'Odd', priceBySize: null, flatPrice: 4333 };
    const r = calculatePrice({ weightLb: 10, coatTypeId: 'short', condition: 'good', baseService: odd, addons: [] }, { ...settings, roundTo: 5 });
    expect(r.subtotal).toBe(4333);
    expect(r.total).toBe(4500);
    expect(r.rounding).toBe(167);
  });
  it('surchargeAmount handles undefined', () => {
    expect(surchargeAmount(undefined, 5000)).toBe(0);
  });
});
