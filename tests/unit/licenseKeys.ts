import { newPayload, signToken, type TokenPayload } from '@/license/token';

/** Throwaway key pair made at test time; no private key is ever stored. */
export async function makeKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicJwk: await crypto.subtle.exportKey('jwk', pair.publicKey),
  };
}

export const tokenFor = (
  privateJwk: JsonWebKey,
  deviceId: string,
  extra: Partial<TokenPayload> = {},
  now = Date.now(),
) => signToken({ ...newPayload('hash', deviceId, 'buyer@example.com', now), ...extra }, privateJwk);
