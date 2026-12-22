import { DAY_MS, type TokenPayload } from './token';

export type LicenseState = 'unlicensed' | 'active' | 'needs_recheck' | 'grace_expired' | 'revoked';

export function computeState(
  payload: TokenPayload | null,
  opts: { revoked?: boolean; lastSeenAt?: number },
  now: number,
): LicenseState {
  if (!payload) return 'unlicensed';
  if (opts.revoked) return 'revoked';
  const lastSeen = opts.lastSeenAt ?? 0;
  // Winding the clock back never extends the grace period.
  if (Math.max(now, lastSeen) > payload.graceUntil) return 'grace_expired';
  if (now > payload.recheckAfter || lastSeen - now > DAY_MS) return 'needs_recheck';
  return 'active';
}
