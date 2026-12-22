/**
 * Activation token format, shared by the client and the /api functions.
 * base64url(JSON payload) "." base64url(ES256 signature of the first part).
 * No DOM or path-alias imports: this file is also compiled into the server functions.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const RECHECK_DAYS = 30;
export const GRACE_DAYS = 60;

export interface TokenPayload {
  v: 1;
  keyHash: string;
  deviceId: string;
  email: string;
  /** Epoch milliseconds. */
  issuedAt: number;
  recheckAfter: number;
  graceUntil: number;
}

const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newPayload(keyHash: string, deviceId: string, email: string, now = Date.now()): TokenPayload {
  return {
    v: 1,
    keyHash,
    deviceId,
    email,
    issuedAt: now,
    recheckAfter: now + RECHECK_DAYS * DAY_MS,
    graceUntil: now + GRACE_DAYS * DAY_MS,
  };
}

export async function signToken(payload: TokenPayload, privateJwk: JsonWebKey): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', privateJwk, ALG, false, ['sign']);
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign(SIGN, key, new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Returns the payload only if the signature is valid for this public key. */
export async function readToken(token: string, publicJwk: JsonWebKey): Promise<TokenPayload | null> {
  try {
    const [body, sig, extra] = token.split('.');
    if (!body || !sig || extra !== undefined) return null;
    const { kty, crv, x, y } = publicJwk;
    const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y }, ALG, false, ['verify']);
    const ok = await crypto.subtle.verify(SIGN, key, fromBase64Url(sig), new TextEncoder().encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as TokenPayload;
    return p.v === 1 && typeof p.deviceId === 'string' && typeof p.graceUntil === 'number' ? p : null;
  } catch {
    return null;
  }
}
