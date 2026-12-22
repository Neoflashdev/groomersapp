import { newPayload, signToken } from '../src/license/token.js';
import { serverConfig } from './_lib/config.js';
import { isRevoked, verifyLicense } from './_lib/gumroad.js';
import { fail, json, readBody } from './_lib/http.js';
import { checkSession, sessionBody } from './_lib/session.js';

export async function POST(request: Request): Promise<Response> {
  const input = await readBody(request, sessionBody);
  if (!input.ok) return input.response;
  const config = serverConfig();
  if (!config) return fail('not_configured', 500);
  const old = await checkSession(input.data, config.signingKey);
  if (!old) return fail('bad_request', 401);

  const result = await verifyLicense(config.productId, input.data.licenseKey, false);
  if (result.kind === 'invalid') return fail('invalid_key', 404);
  if (result.kind === 'unavailable') return fail('gumroad_unavailable', 503);
  if (isRevoked(result.purchase)) return fail('revoked', 403, { revoked: true });
  const payload = newPayload(old.keyHash, old.deviceId, result.purchase.email ?? old.email);
  return json({ token: await signToken(payload, config.signingKey) });
}
