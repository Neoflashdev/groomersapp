import { getSettings, updateSettings } from '@/db/repo';
import { requestPersistence } from '@/lib/storage';

/** Ask the browser to keep our data (call after the first meaningful save). Only asks once. */
export async function ensurePersistence(): Promise<void> {
  try {
    const s = await getSettings();
    if (s.persistRequested) return;
    await updateSettings({ persistRequested: true });
    await requestPersistence();
  } catch {
    /* non-critical */
  }
}
