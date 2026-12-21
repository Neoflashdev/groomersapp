import type {
  CoatCondition,
  PriceBySize,
  Service,
  Settings,
  SizeBand,
  Surcharge,
} from '@/db/schema';

export type PricingSettings = Pick<
  Settings,
  'sizeBands' | 'coatTypes' | 'mattingSurcharges' | 'roundTo'
>;

export const SIZE_BAND_LABELS: Record<SizeBand, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  xl: 'XL',
};

export const COAT_CONDITION_LABELS: Record<CoatCondition, string> = {
  good: 'Good (no matting)',
  light_matting: 'Light matting',
  moderate_matting: 'Moderate matting',
  severe_matting: 'Severe matting',
};

/** Derive the size band from weight using settings thresholds (upper bounds are exclusive). */
export function sizeBandFor(weightLb: number, bands: PricingSettings['sizeBands']): SizeBand {
  if (weightLb < bands.smallMax) return 'small';
  if (weightLb < bands.mediumMax) return 'medium';
  if (weightLb < bands.largeMax) return 'large';
  return 'xl';
}

export function sizeBandRangeLabel(band: SizeBand, b: PricingSettings['sizeBands']): string {
  switch (band) {
    case 'small':
      return `under ${b.smallMax} lb`;
    case 'medium':
      return `${b.smallMax}–${b.mediumMax - 1} lb`;
    case 'large':
      return `${b.mediumMax}–${b.largeMax - 1} lb`;
    case 'xl':
      return `${b.largeMax}+ lb`;
  }
}

/** Price of a service in cents for a size band: size price when defined, otherwise flat price. */
export function servicePrice(
  service: Pick<Service, 'priceBySize' | 'flatPrice'>,
  band: SizeBand,
): number {
  if (service.priceBySize) return service.priceBySize[band as keyof PriceBySize] ?? 0;
  return service.flatPrice ?? 0;
}

export function surchargeAmount(s: Surcharge | undefined, baseCents: number): number {
  if (!s) return 0;
  return s.mode === 'flat' ? Math.round(s.value) : Math.round((baseCents * s.value) / 100);
}

export function roundCents(cents: number, roundTo: 0 | 1 | 5): number {
  if (roundTo === 0) return Math.round(cents);
  const step = roundTo * 100;
  return Math.round(cents / step) * step;
}

export interface PriceInput {
  weightLb?: number | null;
  /** Used when weight is unknown. */
  sizeBand?: SizeBand | null;
  coatTypeId?: string | null;
  condition: CoatCondition;
  baseService?: Pick<Service, 'name' | 'priceBySize' | 'flatPrice'> | null;
  addons: Array<Pick<Service, 'name' | 'priceBySize' | 'flatPrice'>>;
}

export interface PriceBreakdown {
  sizeBand: SizeBand;
  baseName: string;
  base: number;
  coatTypeName: string;
  coatPercent: number;
  coatAdj: number;
  condition: CoatCondition;
  mattingLabel: string;
  matting: number;
  addons: Array<{ name: string; amount: number }>;
  addonsTotal: number;
  subtotal: number;
  rounding: number;
  total: number;
}

export function calculatePrice(input: PriceInput, settings: PricingSettings): PriceBreakdown {
  const sizeBand =
    input.weightLb !== null && input.weightLb !== undefined && Number.isFinite(input.weightLb)
      ? sizeBandFor(input.weightLb, settings.sizeBands)
      : (input.sizeBand ?? 'small');
  const base = input.baseService ? servicePrice(input.baseService, sizeBand) : 0;
  const coat = settings.coatTypes.find((c) => c.id === input.coatTypeId);
  const coatPercent = coat?.percent ?? 0;
  const coatAdj = Math.round((base * coatPercent) / 100);
  const surcharge =
    input.condition === 'good' ? undefined : settings.mattingSurcharges[input.condition];
  const matting = surchargeAmount(surcharge, base);
  const mattingLabel =
    input.condition === 'good'
      ? 'No matting'
      : surcharge?.mode === 'percent'
        ? `${COAT_CONDITION_LABELS[input.condition]} (${surcharge.value}% of base)`
        : COAT_CONDITION_LABELS[input.condition];
  const addons = input.addons.map((a) => ({ name: a.name, amount: servicePrice(a, sizeBand) }));
  const addonsTotal = addons.reduce((s, a) => s + a.amount, 0);
  const subtotal = base + coatAdj + matting + addonsTotal;
  const total = roundCents(subtotal, settings.roundTo);
  return {
    sizeBand,
    baseName: input.baseService?.name ?? 'No base service',
    base,
    coatTypeName: coat?.name ?? 'Not set',
    coatPercent,
    coatAdj,
    condition: input.condition,
    mattingLabel,
    matting,
    addons,
    addonsTotal,
    subtotal,
    rounding: total - subtotal,
    total,
  };
}
