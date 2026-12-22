import { z } from 'zod';
import { readToken, sha256Hex, type TokenPayload } from '../../src/license/token.js';

export const sessionBody = z.object({
  token: z.string().min(1).max(1500),
  licenseKey: z.string().min(8).max(100),
});

/** The token must be ours and belong to this license key. */
export async function checkSession(
  body: z.infer<typeof sessionBody>,
  signingKey: JsonWebKey,
): Promise<TokenPayload | null> {
  const payload = await readToken(body.token, signingKey);
  return payload && payload.keyHash === (await sha256Hex(body.licenseKey)) ? payload : null;
}
