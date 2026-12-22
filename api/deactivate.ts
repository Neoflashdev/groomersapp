import { serverConfig } from './_lib/config.js';
import { decrementUses } from './_lib/gumroad.js';
import { fail, json, readBody } from './_lib/http.js';
import { checkSession, sessionBody } from './_lib/session.js';

export async function POST(request: Request): Promise<Response> {
  const input = await readBody(request, sessionBody);
  if (!input.ok) return input.response;
  const config = serverConfig();
  if (!config) return fail('not_configured', 500);
  if (!(await checkSession(input.data, config.signingKey))) return fail('bad_request', 401);
  if (!process.env.GUMROAD_ACCESS_TOKEN) {
    await decrementUses(config.productId, input.data.licenseKey); // logs the warning
    return json({ released: false });
  }
  if (!(await decrementUses(config.productId, input.data.licenseKey))) return fail('gumroad_unavailable', 503);
  return json({ released: true });
}
