import { db } from '@/db/db';
import { uuid } from '@/db/repo';
import { computeState, type LicenseState } from './state';
import { verifyToken } from './verifyToken';
import type { TokenPayload } from './token';

/** Kept in IndexedDB (settings table) and mirrored in localStorage. Never part of backups. */
export interface LicenseRecord {
  id: 'license';
  deviceId: string;
  deviceLabel: string;
  token: string | null;
  licenseKey: string | null;
  lastSeenAt: number;
  lastCheckAt: number | null;
  revoked: boolean;
  savedAt: number;
}

export const STORAGE_KEY = 'gb-license';

export class LicenseError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function deviceLabel(ua = navigator.userAgent): string {
  if (/iPad/.test(ua)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android device';
  if (/Windows/.test(ua)) return 'Windows computer';
  if (/Mac OS/.test(ua)) return 'Mac';
  return 'Computer';
}

function readMirror(): LicenseRecord | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as LicenseRecord | null;
  } catch {
    return null;
  }
}

/** Reads and writes run one at a time, so a slow one cannot overwrite a newer token. */
let queue: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const result = queue.then(fn);
  queue = result.catch(() => {});
  return result;
}

async function write(rec: LicenseRecord): Promise<void> {
  const next = { ...rec, savedAt: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: IndexedDB still has it */
  }
  await db.table('settings').put(next);
}

/** The stored record, newest copy first. Creates the device id on first use. */
async function read(): Promise<LicenseRecord> {
  const stored = (await db.table('settings').get('license')) as LicenseRecord | undefined;
  const mirror = readMirror();
  const best = !stored || (mirror && mirror.savedAt > stored.savedAt) ? mirror : stored;
  if (best) return { ...best, lastSeenAt: Math.max(stored?.lastSeenAt ?? 0, mirror?.lastSeenAt ?? 0) };
  const fresh: LicenseRecord = {
    id: 'license',
    deviceId: uuid(),
    deviceLabel: deviceLabel(),
    token: null,
    licenseKey: null,
    lastSeenAt: 0,
    lastCheckAt: null,
    revoked: false,
    savedAt: 0,
  };
  await write(fresh);
  return fresh;
}

export const loadRecord = (): Promise<LicenseRecord> => locked(read);
export const saveRecord = (rec: LicenseRecord): Promise<void> => locked(() => write(rec));
const patchRecord = (patch: (current: LicenseRecord) => Partial<LicenseRecord>): Promise<void> =>
  locked(async () => {
    const current = await read();
    await write({ ...current, ...patch(current) });
  });

async function payloadOf(rec: LicenseRecord): Promise<TokenPayload | null> {
  const p = rec.token ? await verifyToken(rec.token) : null;
  return p && p.deviceId === rec.deviceId ? p : null;
}

export interface LicenseInfo {
  state: LicenseState;
  record: LicenseRecord;
  payload: TokenPayload | null;
}

export async function getLicenseInfo(now = Date.now()): Promise<LicenseInfo> {
  const record = await loadRecord();
  const payload = await payloadOf(record);
  const state = computeState(payload, record, now);
  if (now > record.lastSeenAt) {
    await patchRecord((cur) => ({ lastSeenAt: Math.max(cur.lastSeenAt, now) }));
  }
  return { state, record, payload };
}

export const getLicenseState = async (now?: number): Promise<LicenseState> => (await getLicenseInfo(now)).state;

const OFFLINE = 'You are offline. Connect to the internet and try again.';
const UNREACHABLE = 'We could not reach the license server. Please try again in a few minutes.';

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  if (!navigator.onLine) throw new LicenseError('offline', OFFLINE);
  let data: Record<string, unknown>;
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new LicenseError('gumroad_unavailable', UNREACHABLE);
  }
  if (typeof data.error === 'string')
    throw new LicenseError(data.error, typeof data.message === 'string' ? data.message : UNREACHABLE);
  return data;
}

/** Store a token from the server, but only if this app can verify it. */
async function acceptToken(rec: LicenseRecord, token: unknown, licenseKey: string): Promise<void> {
  const next = { ...rec, token: String(token ?? ''), licenseKey };
  if (!(await payloadOf(next)))
    throw new LicenseError('bad_token', 'The license server sent a reply this app could not verify. Please contact support.');
  const now = Date.now();
  await patchRecord(() => ({ token: next.token, licenseKey, revoked: false, lastCheckAt: now, lastSeenAt: now }));
}

export async function activate(licenseKey: string): Promise<void> {
  const key = licenseKey.trim();
  const rec = await loadRecord();
  const data = await post('/api/activate', { licenseKey: key, deviceId: rec.deviceId, deviceLabel: rec.deviceLabel });
  await acceptToken(rec, data.token, key);
}

/** Refresh the token. A refunded purchase is remembered as revoked. */
export async function recheck(): Promise<void> {
  const rec = await loadRecord();
  if (!rec.token || !rec.licenseKey) return;
  try {
    const data = await post('/api/recheck', { token: rec.token, licenseKey: rec.licenseKey });
    await acceptToken(rec, data.token, rec.licenseKey);
  } catch (e) {
    if (e instanceof LicenseError && e.code === 'revoked') await patchRecord(() => ({ revoked: true }));
    throw e;
  }
}

/** Forget the license on this device (keeps the device id and all business data). */
export async function clearLicense(): Promise<void> {
  await patchRecord(() => ({ token: null, licenseKey: null, revoked: false, lastCheckAt: null, lastSeenAt: 0 }));
}

/** Release this device's slot. Returns false if the server could not free it. */
export async function deactivate(): Promise<boolean> {
  const rec = await loadRecord();
  const data = await post('/api/deactivate', { token: rec.token, licenseKey: rec.licenseKey });
  await clearLicense();
  return data.released !== false;
}

export const maskKey = (key: string | null): string => (key ? `••••-${key.slice(-4)}` : '—');
