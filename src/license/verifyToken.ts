import { publicKey } from './publicKey';
import { readToken, type TokenPayload } from './token';

/** Verify a token with the public key built into the app. */
export async function verifyToken(token: string, key: JsonWebKey | null = publicKey()): Promise<TokenPayload | null> {
  return key ? readToken(token, key) : null;
}
