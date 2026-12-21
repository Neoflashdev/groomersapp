import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import { defaultSettings } from '@/domain/defaults';
import type { Settings } from '@/db/schema';

const FALLBACK = defaultSettings('1970-01-01T00:00:00.000Z');

/** Live settings; returns defaults until loaded. */
export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('settings'), []);
  return s ? { ...FALLBACK, ...s } : FALLBACK;
}

export function useSettingsLoaded(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('settings'), []);
}

export const notDeleted = <T extends { deletedAt: string | null }>(r: T) => !r.deletedAt;

export function useOwners() {
  return useLiveQuery(async () => (await db.owners.toArray()).filter(notDeleted), []);
}
export function usePets() {
  return useLiveQuery(async () => (await db.pets.toArray()).filter(notDeleted), []);
}
export function useAppointments() {
  return useLiveQuery(async () => (await db.appointments.toArray()).filter(notDeleted), []);
}
export function useVaccines() {
  return useLiveQuery(async () => (await db.vaccines.toArray()).filter(notDeleted), []);
}
export function useServices() {
  return useLiveQuery(async () => (await db.services.toArray()).filter(notDeleted), []);
}
export function usePayments() {
  return useLiveQuery(async () => (await db.payments.toArray()).filter(notDeleted), []);
}

/** Current time that refreshes every minute (for "today" calculations). */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
