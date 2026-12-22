import { APP_NAME, APP_SLUG } from '@/config';
import { db } from '@/db/db';
import { BACKUP_FORMAT, backupFileName } from '@/domain/backup';
import { DEFAULT_BUSINESS_NAME, defaultSettings } from '@/domain/defaults';
import { DEMO_FLAG } from '@/license/demo';
import { STORAGE_KEY } from '@/license/license';

/**
 * The visible name may change; these identifiers may not, or existing
 * data, backups and activated licenses would stop working.
 */
describe('app identity', () => {
  it('shows the new name', () => {
    expect(APP_NAME).toBe('GroomDue');
  });

  it('keeps the identifiers that existing installs depend on', () => {
    expect(APP_SLUG).toBe('groombook');
    expect(db.name).toBe('groombook');
    expect(BACKUP_FORMAT).toBe('groombook-backup');
    expect(backupFileName(new Date(2026, 2, 4, 9, 5))).toBe('groombook-backup-2026-03-04-0905.json');
    expect(STORAGE_KEY).toBe('gb-license');
    expect(DEMO_FLAG).toBe('gb-demo');
  });

  it('does not derive the default business name from the app name', () => {
    expect(DEFAULT_BUSINESS_NAME).toBe('My Grooming');
    expect(defaultSettings('2026-01-01T00:00:00.000Z').businessName).toBe('My Grooming');
  });
});
