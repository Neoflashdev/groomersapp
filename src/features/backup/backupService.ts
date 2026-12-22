import { db } from '@/db/db';
import { getSettings, nowIso, updateSettings } from '@/db/repo';
import { JSON_TABLES, type Photo } from '@/db/schema';
import {
  BACKUP_TABLES,
  buildBackup,
  recordsToWrite,
  type BackupFile,
  type BackupTables,
} from '@/domain/backup';
import { base64ToBlob, blobToBase64 } from '@/lib/photos';
import { APP_VERSION } from '@/config';
import { defaultSettings } from '@/domain/defaults';

export async function readAllTables(): Promise<BackupTables> {
  const out: Record<string, unknown[]> = {};
  for (const t of JSON_TABLES) out[t] = await db.table(t).toArray();
  // The license row (with the raw key) never goes into a backup.
  out.settings = (out.settings as Array<{ id: string }>).filter((r) => r.id === 'settings');
  const photos = await db.photos.toArray();
  out.photos = await Promise.all(
    photos.map(async ({ blob, ...meta }) => ({ ...meta, data: await blobToBase64(blob) })),
  );
  return out as unknown as BackupTables;
}

/** Build a full backup and mark settings.lastBackupAt. */
export async function createBackup(now = new Date()): Promise<BackupFile> {
  await getSettings();
  await updateSettings({ lastBackupAt: now.toISOString() });
  const tables = await readAllTables();
  return buildBackup(tables, { appVersion: APP_VERSION, exportedAt: now.toISOString() });
}

function photosFromBackup(tables: BackupTables): Photo[] {
  return tables.photos.map(({ data, ...meta }) => ({ ...meta, blob: base64ToBlob(data, meta.mime) }));
}

/** Import a validated backup. Runs in one transaction: on any error nothing changes. */
export async function importBackup(backup: BackupFile, mode: 'replace' | 'merge'): Promise<void> {
  const tables = backup.tables;
  const photos = photosFromBackup(tables);
  await db.transaction('rw', db.tables, async () => {
    if (mode === 'replace') {
      const license = await db.table('settings').get('license');
      for (const t of BACKUP_TABLES) await db.table(t).clear();
      for (const t of JSON_TABLES) await db.table(t).bulkAdd(tables[t]);
      await db.photos.bulkAdd(photos);
      if (license) await db.table('settings').put(license);
    } else {
      for (const t of JSON_TABLES) {
        const existing = (await db.table(t).toArray()) as Array<{ id: string; updatedAt: string }>;
        const write = recordsToWrite(existing, tables[t] as Array<{ id: string; updatedAt: string }>);
        await db.table(t).bulkPut(write);
      }
      const existingPhotos = await db.photos.toArray();
      await db.photos.bulkPut(recordsToWrite(existingPhotos, photos));
    }
    const s = await db.settings.get('settings');
    if (!s) {
      await db.settings.put(defaultSettings(nowIso()));
    }
  });
}
