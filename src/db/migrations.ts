import type Dexie from 'dexie';

/**
 * Dexie schema history. Each entry is one IndexedDB version.
 * Never edit an existing entry once shipped; append a new one instead.
 *
 * Example for a future version 2:
 *   {
 *     version: 2,
 *     stores: { pets: 'id, ownerId, name, updatedAt, deletedAt, active, newIndex' },
 *     upgrade: async (tx) => {
 *       await tx.table('pets').toCollection().modify((p) => { p.newField = p.newField ?? null; });
 *     },
 *   }
 */
export interface SchemaVersion {
  version: number;
  stores: Record<string, string | null>;
  upgrade?: (tx: import('dexie').Transaction) => Promise<void>;
}

export const SCHEMA_HISTORY: SchemaVersion[] = [
  {
    version: 1,
    stores: {
      owners: 'id, lastName, firstName, phone, updatedAt, deletedAt',
      pets: 'id, ownerId, name, breed, updatedAt, deletedAt',
      vaccines: 'id, petId, type, expiresOn, updatedAt, deletedAt',
      services: 'id, category, name, updatedAt, deletedAt',
      appointments: 'id, ownerId, start, status, *petIds, updatedAt, deletedAt',
      groomNotes: 'id, appointmentId, petId, [appointmentId+petId], updatedAt, deletedAt',
      acknowledgments: 'id, appointmentId, petId, updatedAt, deletedAt',
      payments: 'id, appointmentId, paidAt, method, updatedAt, deletedAt',
      photos: 'id, createdAt, updatedAt, deletedAt',
      settings: 'id',
    },
  },
];

export function applySchemaHistory(db: Dexie): void {
  for (const v of SCHEMA_HISTORY) {
    const s = db.version(v.version).stores(v.stores);
    if (v.upgrade) s.upgrade(v.upgrade);
  }
}
