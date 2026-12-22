import { subDays } from 'date-fns';
import { db } from './db';
import {
  SOFT_DELETE_TABLES,
  type Appointment,
  type AppointmentStatus,
  type BaseRecord,
  type Owner,
  type Pet,
  type Service,
  type Settings,
  type SoftDeleteTable,
} from './schema';
import { DEFAULT_SERVICES, defaultSettings } from '@/domain/defaults';
import { noShowDelta } from '@/domain/appointments';

export const nowIso = () => new Date().toISOString();

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function stamp<T extends object>(data: T): T & BaseRecord {
  const t = nowIso();
  return { id: uuid(), createdAt: t, updatedAt: t, deletedAt: null, ...data };
}

type CrudTable = SoftDeleteTable | 'groomNotes' | 'acknowledgments';

export async function createRecord<T extends BaseRecord>(
  table: CrudTable,
  data: Omit<T, keyof BaseRecord> & Partial<BaseRecord>,
): Promise<T> {
  const rec = stamp(data) as unknown as T;
  await db.table(table).add(rec);
  return rec;
}

export async function updateRecord<T extends BaseRecord>(
  table: CrudTable,
  id: string,
  changes: Partial<Omit<T, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.table(table).update(id, { ...changes, updatedAt: nowIso() });
}

export async function softDelete(table: SoftDeleteTable, id: string): Promise<void> {
  const t = nowIso();
  await db.table(table).update(id, { deletedAt: t, updatedAt: t });
}

export async function restore(table: SoftDeleteTable, id: string): Promise<void> {
  await db.table(table).update(id, { deletedAt: null, updatedAt: nowIso() });
}

/** Delete an owner; optionally soft-delete their pets too (same timestamp). */
export async function deleteOwner(ownerId: string, withPets: boolean): Promise<void> {
  const t = nowIso();
  await db.transaction('rw', db.owners, db.pets, async () => {
    await db.owners.update(ownerId, { deletedAt: t, updatedAt: t });
    if (withPets) {
      await db.pets
        .where('ownerId')
        .equals(ownerId)
        .filter((p) => !p.deletedAt)
        .modify({ deletedAt: t, updatedAt: t });
    }
  });
}

/** Permanently remove one record (and photos only it referenced are left to purge). */
export async function hardDelete(table: SoftDeleteTable, id: string): Promise<void> {
  await db.table(table).delete(id);
}

/** Purge soft-deleted records older than `days` (default 30). Returns how many were removed. */
export async function purgeDeleted(days = 30, now = new Date()): Promise<number> {
  const cutoff = subDays(now, days).toISOString();
  let n = 0;
  for (const t of SOFT_DELETE_TABLES) {
    const ids = (await db.table(t).toArray())
      .filter((r: BaseRecord) => r.deletedAt && r.deletedAt < cutoff)
      .map((r: BaseRecord) => r.id);
    await db.table(t).bulkDelete(ids);
    n += ids.length;
  }
  return n;
}

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('settings');
  if (s) return { ...defaultSettings(s.createdAt), ...s };
  const d = defaultSettings(nowIso());
  await db.settings.put(d);
  return d;
}

export async function updateSettings(changes: Partial<Settings>): Promise<void> {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...changes, id: 'settings', updatedAt: nowIso() });
}

/** Change appointment status, keeping the owner's noShowCount consistent. */
export async function setAppointmentStatus(id: string, status: AppointmentStatus): Promise<void> {
  await db.transaction('rw', db.appointments, db.owners, async () => {
    const a = await db.appointments.get(id);
    if (!a) return;
    const delta = noShowDelta(a.status, status);
    const t = nowIso();
    await db.appointments.update(id, { status, updatedAt: t });
    if (delta !== 0) {
      const o = await db.owners.get(a.ownerId);
      if (o) {
        await db.owners.update(o.id, {
          noShowCount: Math.max(0, (o.noShowCount ?? 0) + delta),
          updatedAt: t,
        });
      }
    }
  });
}

export async function getActiveServices(): Promise<Service[]> {
  return (await db.services.toArray()).filter((s) => !s.deletedAt && s.active);
}

export function emptyOwner(): Omit<Owner, keyof BaseRecord> {
  return {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    address: { street: '', city: '', state: '', zip: '' },
    emergencyContactName: '',
    emergencyContactPhone: '',
    preferredContact: 'text',
    notes: '',
    noShowCount: 0,
  };
}

export function emptyPet(ownerId: string, defaultWeeks: number): Omit<Pet, keyof BaseRecord> {
  return {
    ownerId,
    name: '',
    species: 'dog',
    breed: '',
    sex: 'unknown',
    spayedNeutered: false,
    birthDate: null,
    ageYears: null,
    weightLb: null,
    coatTypeId: '',
    color: '',
    microchip: '',
    vetName: '',
    vetPhone: '',
    allergies: '',
    healthNotes: '',
    medications: '',
    behaviorFlags: [],
    behaviorNotes: '',
    rebookIntervalWeeks: defaultWeeks,
    photoId: null,
    active: true,
    snoozedUntil: null,
  };
}

export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const license = await db.table('settings').get('license');
    for (const t of db.tables) await t.clear();
    if (license) await db.table('settings').put(license); // deleting data is not deactivating
  });
}

export type { Appointment };

/** First run: create settings and the starter price list. Safe to call repeatedly. */
export async function ensureInitialized(): Promise<void> {
  await db.transaction('rw', db.settings, db.services, async () => {
    const s = await db.settings.get('settings');
    if (s) return;
    const t = nowIso();
    await db.settings.put(defaultSettings(t));
    if ((await db.services.count()) === 0) {
      await db.services.bulkAdd(
        DEFAULT_SERVICES.map((svc) => ({ ...svc, id: uuid(), createdAt: t, updatedAt: t, deletedAt: null, active: true })),
      );
    }
  });
}
