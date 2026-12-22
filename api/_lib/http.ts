import { z } from 'zod';

export const MAX_BODY_BYTES = 2048;

export const MESSAGES = {
  invalid_key: 'That license key was not found. Check for typos and copy it straight from your Gumroad receipt.',
  refunded: 'This purchase was refunded or cancelled, so the key no longer works.',
  device_limit: 'This key is already in use on the maximum number of devices. Deactivate one (Settings → License) and try again.',
  gumroad_unavailable: 'We could not reach the license server. Please try again in a few minutes.',
  bad_request: 'Something was wrong with that request. Please reload the app and try again.',
  revoked: 'This license was refunded or cancelled.',
  not_configured: 'Activation is not set up yet. Please contact support.',
} as const;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export function fail(code: keyof typeof MESSAGES, status: number, extra: object = {}): Response {
  return json({ error: code, message: MESSAGES[code], ...extra }, status);
}

function originAllowed(origin: string | null): boolean {
  if (!origin) return false;
  const allowed = process.env.APP_ORIGIN?.replace(/\/+$/, '');
  if (allowed && origin === allowed) return true;
  const dev = process.env.VERCEL_ENV !== 'production';
  return dev && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

/** Same-origin check, size limit and schema validation. */
export async function readBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  const no = (status: number) => ({ ok: false as const, response: fail('bad_request', status) });
  if (!originAllowed(request.headers.get('origin'))) return no(403);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return no(413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return no(413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return no(400);
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : no(400);
}
