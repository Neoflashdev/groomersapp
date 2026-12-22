import { z } from 'zod';
import { newPayload, sha256Hex, signToken } from '../src/license/token.js';
import { serverConfig } from './_lib/config.js';
import { decrementUses, isRevoked, verifyLicense } from './_lib/gumroad.js';
import { fail, json, readBody } from './_lib/http.js';

const body = z.object({
  licenseKey: z.string().trim().min(8).max(100),
  deviceId: z.string().uuid(),
  deviceLabel: z.string().max(60),
});

export async function POST(request: Request): Promise<Response> {
  const input = await readBody(request, body);
  if (!input.ok) return input.response;
  const config = serverConfig();
  if (!config) return fail('not_configured', 500);
  const { licenseKey, deviceId } = input.data;

  const result = await verifyLicense(config.productId, licenseKey, true);
  if (result.kind === 'invalid') return fail('invalid_key', 404);
  if (result.kind === 'unavailable') return fail('gumroad_unavailable', 503);
  if (isRevoked(result.purchase)) return fail('refunded', 403);
  if (result.uses > config.maxDevices) {
    await decrementUses(config.productId, licenseKey);
    return fail('device_limit', 403);
  }
  const payload = newPayload(await sha256Hex(licenseKey), deviceId, result.purchase.email ?? '');
  return json({ token: await signToken(payload, config.signingKey) });
}
