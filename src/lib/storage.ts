export interface StorageInfo {
  usage: number;
  quota: number;
  percent: number;
  persisted: boolean | null;
  supported: boolean;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (!nav?.storage?.estimate) return { usage: 0, quota: 0, percent: 0, persisted: null, supported: false };
  const est = await nav.storage.estimate();
  const usage = est.usage ?? 0;
  const quota = est.quota ?? 0;
  const persisted = nav.storage.persisted ? await nav.storage.persisted() : null;
  return { usage, quota, percent: quota ? (usage / quota) * 100 : 0, persisted, supported: true };
}

export async function requestPersistence(): Promise<boolean | null> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (!nav?.storage?.persist) return null;
  try {
    return await nav.storage.persist();
  } catch {
    return false;
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
