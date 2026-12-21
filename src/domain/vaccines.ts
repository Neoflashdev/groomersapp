import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Vaccine, VaccineType } from '@/db/schema';

export const VACCINE_LABELS: Record<VaccineType, string> = {
  rabies: 'Rabies',
  distemper: 'Distemper',
  parvo: 'Parvo',
  bordetella: 'Bordetella',
  other: 'Other',
};

export type VaccineRecordStatus = 'ok' | 'expiring' | 'expired';
export type PetVaccineStatus = 'ok' | 'expiring' | 'expired' | 'missing_rabies';

export const PET_VACCINE_STATUS_LABELS: Record<PetVaccineStatus, string> = {
  ok: 'Vaccines OK',
  expiring: 'Expiring soon',
  expired: 'Expired',
  missing_rabies: 'Missing rabies',
};

/** Days until expiry (negative when expired). Expires-on day itself counts as still valid. */
export function daysUntilExpiry(expiresOn: string, today: Date): number {
  return differenceInCalendarDays(parseISO(expiresOn), today);
}

export function vaccineRecordStatus(
  v: Pick<Vaccine, 'expiresOn'>,
  today: Date,
  alertDays: number,
): VaccineRecordStatus {
  const d = daysUntilExpiry(v.expiresOn, today);
  if (d < 0) return 'expired';
  if (d <= alertDays) return 'expiring';
  return 'ok';
}

/** Latest record per vaccine type (by expiry), ignoring soft-deleted records. */
export function latestByType(vaccines: Vaccine[]): Vaccine[] {
  const map = new Map<string, Vaccine>();
  for (const v of vaccines) {
    if (v.deletedAt) continue;
    const key = v.type === 'other' ? `other:${v.notes.trim().toLowerCase()}` : v.type;
    const prev = map.get(key);
    if (!prev || v.expiresOn > prev.expiresOn) map.set(key, v);
  }
  return [...map.values()];
}

export interface PetVaccineSummary {
  status: PetVaccineStatus;
  rabies: VaccineRecordStatus | 'missing';
  rabiesExpiresOn: string | null;
  problems: Array<{ vaccine: Vaccine; status: VaccineRecordStatus; days: number }>;
}

/**
 * Overall vaccine status for a pet.
 * Priority: expired > missing_rabies > expiring > ok.
 * Only the latest record of each type counts, so an old expired rabies record
 * is superseded by a newer one.
 */
export function petVaccineSummary(
  vaccines: Vaccine[],
  today: Date,
  alertDays: number,
): PetVaccineSummary {
  const latest = latestByType(vaccines);
  const rabies = latest.find((v) => v.type === 'rabies') ?? null;
  const problems = latest
    .map((v) => ({
      vaccine: v,
      status: vaccineRecordStatus(v, today, alertDays),
      days: daysUntilExpiry(v.expiresOn, today),
    }))
    .filter((p) => p.status !== 'ok')
    .sort((a, b) => a.days - b.days);
  let status: PetVaccineStatus = 'ok';
  if (problems.some((p) => p.status === 'expired')) status = 'expired';
  else if (!rabies) status = 'missing_rabies';
  else if (problems.some((p) => p.status === 'expiring')) status = 'expiring';
  return {
    status,
    rabies: rabies ? vaccineRecordStatus(rabies, today, alertDays) : 'missing',
    rabiesExpiresOn: rabies?.expiresOn ?? null,
    problems,
  };
}

/** True when rabies is missing or expired: show a warning when booking. */
export function hasRabiesProblem(summary: PetVaccineSummary): boolean {
  return summary.rabies === 'missing' || summary.rabies === 'expired';
}
