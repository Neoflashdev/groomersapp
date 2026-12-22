const BASE = 'https://api.gumroad.com/v2/licenses';
const TIMEOUT_MS = 8000;

export interface Purchase {
  email?: string;
  refunded?: boolean;
  disputed?: boolean;
  dispute_won?: boolean;
  chargebacked?: boolean;
}

export type VerifyResult =
  | { kind: 'ok'; uses: number; purchase: Purchase }
  | { kind: 'invalid' }
  | { kind: 'unavailable' };

export const isRevoked = (p: Purchase): boolean =>
  !!p.refunded || !!p.chargebacked || (!!p.disputed && !p.dispute_won);

async function call(path: string, method: 'POST' | 'PUT', params: Record<string, string>): Promise<Response> {
  return fetch(`${BASE}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function verifyLicense(productId: string, licenseKey: string, increment: boolean): Promise<VerifyResult> {
  try {
    const res = await call('verify', 'POST', {
      product_id: productId,
      license_key: licenseKey,
      increment_uses_count: String(increment),
    });
    if (res.status === 404) return { kind: 'invalid' };
    if (!res.ok) return { kind: 'unavailable' };
    const data = (await res.json()) as { success?: boolean; uses?: number; purchase?: Purchase };
    if (!data.success || !data.purchase) return { kind: 'invalid' };
    return { kind: 'ok', uses: data.uses ?? 0, purchase: data.purchase };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Free one activation. Needs GUMROAD_ACCESS_TOKEN; returns false if it could not. */
export async function decrementUses(productId: string, licenseKey: string): Promise<boolean> {
  const token = process.env.GUMROAD_ACCESS_TOKEN;
  if (!token) {
    console.warn('GUMROAD_ACCESS_TOKEN is not set; the uses count was not decremented.');
    return false;
  }
  try {
    const res = await call('decrement_uses_count', 'PUT', {
      access_token: token,
      product_id: productId,
      license_key: licenseKey,
    });
    if (!res.ok) console.warn(`Gumroad decrement_uses_count failed with status ${res.status}`);
    return res.ok;
  } catch {
    console.warn('Gumroad decrement_uses_count could not be reached');
    return false;
  }
}
