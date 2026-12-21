import { backupFileName, buildBackup, countTables, mergeBackupTables, mergeRecords, parseBackup, recordsToWrite, type BackupTables } from '@/domain/backup';
import { defaultSettings } from '@/domain/defaults';
import { DB_VERSION } from '@/db/schema';
import { makeAppt, makePet, makeVaccine } from './helpers';

const T = '2026-01-01T00:00:00.000Z';
function tables(): BackupTables {
  return {
    owners: [{ id: 'o1', createdAt: T, updatedAt: T, deletedAt: null, firstName: 'Ann', lastName: 'Lee', phone: '5551234567', email: '', address: { street: '', city: '', state: '', zip: '' }, emergencyContactName: '', emergencyContactPhone: '', preferredContact: 'text', notes: '', noShowCount: 0 }],
    pets: [makePet({ ownerId: 'o1' })],
    vaccines: [makeVaccine()],
    services: [],
    appointments: [makeAppt()],
    groomNotes: [],
    acknowledgments: [],
    payments: [],
    settings: [defaultSettings(T, 'UTC')],
    photos: [{ id: 'ph1', createdAt: T, updatedAt: T, deletedAt: null, mime: 'image/jpeg', width: 1, height: 1, bytes: 3, data: 'AQID' }],
  };
}
const valid = () => buildBackup(tables(), { appVersion: '1.0.0', exportedAt: T });

describe('backup validation', () => {
  it('accepts a valid file and counts records', () => {
    const r = parseBackup(JSON.stringify(valid()));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.counts.owners).toBe(1);
      expect(r.counts.photos).toBe(1);
      expect(r.backup.schemaVersion).toBe(DB_VERSION);
    }
    expect(countTables(tables()).pets).toBe(1);
  });
  it('rejects non-JSON', () => {
    const r = parseBackup('{not json');
    expect(r.ok).toBe(false);
  });
  it('rejects foreign files', () => {
    expect(parseBackup(JSON.stringify({ hello: 'world' })).ok).toBe(false);
    expect(parseBackup('[]').ok).toBe(false);
    expect(parseBackup('null').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...valid(), format: 'other-app' })).ok).toBe(false);
  });
  it('rejects old and too-new schema versions', () => {
    const old = parseBackup(JSON.stringify({ ...valid(), schemaVersion: 0 }));
    expect(old.ok).toBe(false);
    if (!old.ok) expect(old.error).toMatch(/old/);
    const newer = parseBackup(JSON.stringify({ ...valid(), schemaVersion: DB_VERSION + 1 }));
    expect(newer.ok).toBe(false);
    if (!newer.ok) expect(newer.error).toMatch(/newer/);
  });
  it('rejects malformed records with a clear location', () => {
    const b = valid();
    (b.tables.pets[0] as unknown as Record<string, unknown>).name = 42;
    const r = parseBackup(JSON.stringify(b));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('pets');
    const missing = valid() as unknown as { tables: Record<string, unknown> };
    delete missing.tables.owners;
    expect(parseBackup(JSON.stringify(missing)).ok).toBe(false);
  });
  it('rejects duplicate ids', () => {
    const b = valid();
    b.tables.pets.push({ ...b.tables.pets[0] });
    expect(parseBackup(JSON.stringify(b)).ok).toBe(false);
  });
  it('file name format', () => {
    expect(backupFileName(new Date(2026, 2, 4, 9, 5))).toBe('groombook-backup-2026-03-04-0905.json');
  });
});

describe('merge', () => {
  it('newer updatedAt wins, ties keep existing, new records added', () => {
    const existing = [{ id: 'a', updatedAt: '2026-01-02', v: 'old-newer' }, { id: 'b', updatedAt: '2026-01-01', v: 'b-old' }, { id: 'c', updatedAt: '2026-01-01', v: 'c-existing' }];
    const incoming = [{ id: 'a', updatedAt: '2026-01-01', v: 'in-older' }, { id: 'b', updatedAt: '2026-01-05', v: 'b-new' }, { id: 'c', updatedAt: '2026-01-01', v: 'c-incoming' }, { id: 'd', updatedAt: '2026-01-01', v: 'd' }];
    const m = Object.fromEntries(mergeRecords(existing, incoming).map((r) => [r.id, r.v]));
    expect(m).toEqual({ a: 'old-newer', b: 'b-new', c: 'c-existing', d: 'd' });
    expect(recordsToWrite(existing, incoming).map((r) => r.id)).toEqual(['b', 'd']);
  });
  it('merges whole table sets', () => {
    const a = tables();
    const b = tables();
    b.pets = [makePet({ id: 'pet1', name: 'Renamed', updatedAt: '2026-02-01T00:00:00.000Z' }), makePet({ id: 'pet2' })];
    const m = mergeBackupTables(a, b);
    expect(m.pets.map((p) => p.name).sort()).toEqual(['Bella', 'Renamed']);
    expect(m.owners).toHaveLength(1);
  });
});
