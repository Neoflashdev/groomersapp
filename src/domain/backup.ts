import { z } from 'zod';
import { format } from 'date-fns';
import {
  DB_VERSION,
  JSON_TABLES,
  photoBackupSchema,
  tableSchemas,
  type JsonTableName,
  type PhotoBackup,
} from '@/db/schema';
import { APP_SLUG } from '@/config';

export const BACKUP_FORMAT = 'groombook-backup';

export const backupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int(),
  appVersion: z.string(),
  exportedAt: z.string(),
  tables: z.object({
    owners: z.array(tableSchemas.owners),
    pets: z.array(tableSchemas.pets),
    vaccines: z.array(tableSchemas.vaccines),
    services: z.array(tableSchemas.services),
    appointments: z.array(tableSchemas.appointments),
    groomNotes: z.array(tableSchemas.groomNotes),
    acknowledgments: z.array(tableSchemas.acknowledgments),
    payments: z.array(tableSchemas.payments),
    settings: z.array(tableSchemas.settings),
    photos: z.array(photoBackupSchema),
  }),
});
export type BackupFile = z.infer<typeof backupFileSchema>;
export type BackupTables = BackupFile['tables'];
export type BackupTableName = keyof BackupTables;

export const BACKUP_TABLES: BackupTableName[] = [...JSON_TABLES, 'photos'];

export const BACKUP_TABLE_LABELS: Record<BackupTableName, string> = {
  owners: 'owners',
  pets: 'pets',
  vaccines: 'vaccine records',
  services: 'services',
  appointments: 'appointments',
  groomNotes: 'groom notes',
  acknowledgments: 'acknowledgments',
  payments: 'payments',
  settings: 'settings',
  photos: 'photos',
};

export function backupFileName(date: Date): string {
  return `${APP_SLUG}-backup-${format(date, 'yyyy-MM-dd-HHmm')}.json`;
}

export function buildBackup(
  tables: BackupTables,
  meta: { appVersion: string; exportedAt: string },
): BackupFile {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: DB_VERSION,
    appVersion: meta.appVersion,
    exportedAt: meta.exportedAt,
    tables,
  };
}

export type ParseResult =
  | { ok: true; backup: BackupFile; counts: Record<BackupTableName, number> }
  | { ok: false; error: string };

/**
 * Upgrade older backup structures to the current schema version.
 * Version 1 is the first version, so there is nothing to migrate yet.
 * When DB_VERSION becomes 2, add: if (raw.schemaVersion === 1) { ...transform...; raw.schemaVersion = 2 }
 */
export function migrateBackup(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/** Validate a backup file's text. Never throws; returns a friendly error message instead. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not a valid backup (it could not be read as JSON).' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'This file is not a GroomBook backup.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'This file is not a GroomBook backup.' };
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'This backup is from an unsupported old version and cannot be imported.' };
  }
  if (obj.schemaVersion > DB_VERSION) {
    return {
      ok: false,
      error: 'This backup was made by a newer version of the app. Please update the app first.',
    };
  }
  const migrated = migrateBackup(obj);
  const result = backupFileSchema.safeParse(migrated);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue ? issue.path.join(' › ') : '';
    return {
      ok: false,
      error: `This backup file is damaged or incomplete${where ? ` (problem at ${where})` : ''}. Nothing was changed.`,
    };
  }
  const ids = new Set<string>();
  for (const t of BACKUP_TABLES) {
    for (const r of result.data.tables[t] as Array<{ id: string }>) {
      const k = `${t}:${r.id}`;
      if (ids.has(k)) return { ok: false, error: `This backup has duplicate records in ${t}.` };
      ids.add(k);
    }
  }
  return { ok: true, backup: result.data, counts: countTables(result.data.tables) };
}

export function countTables(tables: BackupTables): Record<BackupTableName, number> {
  const counts = {} as Record<BackupTableName, number>;
  for (const t of BACKUP_TABLES) counts[t] = tables[t].length;
  return counts;
}

type Stamped = { id: string; updatedAt: string };

/**
 * Merge rule: records are matched by id; the one with the newer `updatedAt` wins.
 * Ties keep the existing record. Records only on one side are kept.
 */
export function mergeRecords<T extends Stamped>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const r of existing) map.set(r.id, r);
  for (const r of incoming) {
    const cur = map.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) map.set(r.id, r);
  }
  return [...map.values()];
}

/** Records from `incoming` that should be written when merging into `existing`. */
export function recordsToWrite<T extends Stamped>(existing: T[], incoming: T[]): T[] {
  const map = new Map(existing.map((r) => [r.id, r]));
  return incoming.filter((r) => {
    const cur = map.get(r.id);
    return !cur || r.updatedAt > cur.updatedAt;
  });
}

export function mergeBackupTables(existing: BackupTables, incoming: BackupTables): BackupTables {
  const out = {} as Record<BackupTableName, unknown[]>;
  for (const t of BACKUP_TABLES) {
    out[t] = mergeRecords(
      existing[t] as unknown as Stamped[],
      incoming[t] as unknown as Stamped[],
    );
  }
  return out as unknown as BackupTables;
}

export type { JsonTableName, PhotoBackup };
