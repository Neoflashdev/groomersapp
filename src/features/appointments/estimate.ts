import type { Pet, PlannedPet, Service, Settings } from '@/db/schema';
import { calculatePrice, type PriceBreakdown } from '@/domain/pricing';

export function estimateForPet(pp: PlannedPet, pet: Pet | undefined, services: Service[], settings: Settings): PriceBreakdown {
  const base = services.find((s) => s.id === pp.baseServiceId) ?? null;
  const addons = pp.addonIds.map((id) => services.find((s) => s.id === id)).filter((s): s is Service => !!s);
  return calculatePrice(
    { weightLb: pet?.weightLb ?? null, coatTypeId: pet?.coatTypeId, condition: pp.coatCondition, baseService: base, addons },
    settings,
  );
}

export function estimateDuration(plannedPets: PlannedPet[], services: Service[], fallback: number): number {
  let total = 0;
  for (const pp of plannedPets) {
    const ids = [pp.baseServiceId, ...pp.addonIds].filter(Boolean) as string[];
    for (const id of ids) total += services.find((s) => s.id === id)?.durationMinutes ?? 0;
  }
  return total > 0 ? Math.ceil(total / 15) * 15 : fallback;
}
