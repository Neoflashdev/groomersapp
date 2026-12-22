// @vitest-environment node
import { POST as activate } from '../../api/activate';
import { POST as recheck } from '../../api/recheck';
import { POST as deactivate } from '../../api/deactivate';
import { readToken, sha256Hex } from '@/license/token';
import { makeKeys } from './licenseKeys';

const ORIGIN = 'https://groombook.example';
const KEY = 'AAAA1111-BBBB2222-CCCC3333';
const DEVICE = '123e4567-e89b-42d3-a456-426614174000';
let keys: Awaited<ReturnType<typeof makeKeys>>;
let gumroad: ReturnType<typeof vi.fn>;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const sale = (purchase: object = {}, uses = 1) =>
  reply(200, { success: true, uses, purchase: { email: 'buyer@example.com', ...purchase } });

const req = (body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(`${ORIGIN}/api/x`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const activateBody = { licenseKey: KEY, deviceId: DEVICE, deviceLabel: 'iPhone' };
const call = async (res: Promise<Response>) => {
  const r = await res;
  return { status: r.status, cache: r.headers.get('cache-control'), body: (await r.json()) as Record<string, string> };
};
const freshToken = async () => (await call(activate(req(activateBody)))).body.token;
const sentTo = (n: number) => {
  const [url, init] = gumroad.mock.calls[n] as [string, RequestInit];
  return { url, method: init.method, params: Object.fromEntries(new URLSearchParams(init.body as string)) };
};

beforeAll(async () => {
  keys = await makeKeys();
});
beforeEach(() => {
  vi.stubEnv('GUMROAD_PRODUCT_ID', 'prod_1');
  vi.stubEnv('LICENSE_SIGNING_PRIVATE_KEY', JSON.stringify(keys.privateJwk));
  vi.stubEnv('GUMROAD_ACCESS_TOKEN', 'seller-token');
  vi.stubEnv('APP_ORIGIN', ORIGIN);
  vi.stubEnv('MAX_DEVICES', '');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  gumroad = vi.fn(async () => sale());
  vi.stubGlobal('fetch', gumroad);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/activate', () => {
  it('returns a signed token for a valid key and counts the use', async () => {
    const r = await call(activate(req(activateBody)));
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    const p = await readToken(r.body.token, keys.publicJwk);
    expect(p).toMatchObject({ deviceId: DEVICE, email: 'buyer@example.com', keyHash: await sha256Hex(KEY) });
    expect(r.body.token).not.toContain(KEY);
    expect(sentTo(0)).toEqual({
      url: 'https://api.gumroad.com/v2/licenses/verify',
      method: 'POST',
      params: { product_id: 'prod_1', license_key: KEY, increment_uses_count: 'true' },
    });
  });

  it.each([
    ['unknown key (404)', () => reply(404, { success: false }), 404, 'invalid_key'],
    ['success false', () => reply(200, { success: false }), 404, 'invalid_key'],
    ['refunded', () => sale({ refunded: true }), 403, 'refunded'],
    ['chargebacked', () => sale({ chargebacked: true }), 403, 'refunded'],
    ['open dispute', () => sale({ disputed: true, dispute_won: false }), 403, 'refunded'],
    ['Gumroad 500', () => reply(500, {}), 503, 'gumroad_unavailable'],
  ])('rejects: %s', async (_n, res, status, code) => {
    gumroad.mockImplementation(async () => res());
    const r = await call(activate(req(activateBody)));
    expect([r.status, r.body.error]).toEqual([status, code]);
    expect(r.body.message).toBeTruthy();
  });

  it('accepts a dispute the seller won', async () => {
    gumroad.mockImplementation(async () => sale({ disputed: true, dispute_won: true }));
    expect((await call(activate(req(activateBody)))).status).toBe(200);
  });

  it('reports a Gumroad timeout as gumroad_unavailable', async () => {
    gumroad.mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    expect((await call(activate(req(activateBody)))).body.error).toBe('gumroad_unavailable');
  });

  it('allows up to MAX_DEVICES, then refuses and gives the use back', async () => {
    gumroad.mockImplementationOnce(async () => sale({}, 3));
    expect((await call(activate(req(activateBody)))).status).toBe(200);
    gumroad.mockClear();
    gumroad.mockImplementationOnce(async () => sale({}, 4));
    expect((await call(activate(req(activateBody)))).body.error).toBe('device_limit');
    expect(sentTo(1)).toEqual({
      url: 'https://api.gumroad.com/v2/licenses/decrement_uses_count',
      method: 'PUT',
      params: { access_token: 'seller-token', product_id: 'prod_1', license_key: KEY },
    });
  });

  it('honours a custom MAX_DEVICES', async () => {
    vi.stubEnv('MAX_DEVICES', '1');
    gumroad.mockImplementation(async () => sale({}, 2));
    expect((await call(activate(req(activateBody)))).body.error).toBe('device_limit');
  });

  it('skips the decrement without an access token and logs a warning', async () => {
    vi.stubEnv('GUMROAD_ACCESS_TOKEN', '');
    gumroad.mockImplementation(async () => sale({}, 4));
    expect((await call(activate(req(activateBody)))).body.error).toBe('device_limit');
    expect(gumroad).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalled();
  });

  it('still reports the limit if the decrement fails', async () => {
    gumroad.mockImplementationOnce(async () => sale({}, 4)).mockRejectedValueOnce(new Error('down'));
    expect((await call(activate(req(activateBody)))).body.error).toBe('device_limit');
    gumroad.mockImplementationOnce(async () => sale({}, 4)).mockImplementationOnce(async () => reply(401, {}));
    expect((await call(activate(req(activateBody)))).body.error).toBe('device_limit');
  });

  it.each([
    ['not JSON', 'nope'],
    ['short key', { ...activateBody, licenseKey: 'abc' }],
    ['bad device id', { ...activateBody, deviceId: 'x' }],
    ['long label', { ...activateBody, deviceLabel: 'x'.repeat(61) }],
  ])('rejects a bad body: %s', async (_n, body) => {
    const r = await call(activate(req(body)));
    expect([r.status, r.body.error]).toEqual([400, 'bad_request']);
    expect(gumroad).not.toHaveBeenCalled();
  });

  it('rejects bodies over 2 KB, declared or actual', async () => {
    const big = { ...activateBody, extra: 'x'.repeat(3000) };
    expect((await call(activate(req(big)))).status).toBe(413);
    expect((await call(activate(req(activateBody, { origin: ORIGIN, 'content-length': '9999' })))).status).toBe(413);
    expect(gumroad).not.toHaveBeenCalled();
  });

  it('only accepts the app origin (localhost outside production)', async () => {
    expect((await call(activate(req(activateBody, { origin: 'https://evil.example' })))).status).toBe(403);
    expect((await call(activate(req(activateBody, {})))).status).toBe(403);
    expect((await call(activate(req(activateBody, { origin: 'http://localhost:4173' })))).status).toBe(403);
    vi.stubEnv('VERCEL_ENV', 'development');
    expect((await call(activate(req(activateBody, { origin: 'http://localhost:4173' })))).status).toBe(200);
  });

  it('refuses to run without its configuration, before touching Gumroad', async () => {
    vi.stubEnv('LICENSE_SIGNING_PRIVATE_KEY', '');
    expect((await call(activate(req(activateBody)))).body.error).toBe('not_configured');
    vi.stubEnv('LICENSE_SIGNING_PRIVATE_KEY', JSON.stringify(keys.publicJwk));
    expect((await call(activate(req(activateBody)))).status).toBe(500);
    expect(gumroad).not.toHaveBeenCalled();
  });
});

describe('POST /api/recheck', () => {
  it('returns a fresh token without counting a use', async () => {
    const token = await freshToken();
    gumroad.mockClear();
    const r = await call(recheck(req({ token, licenseKey: KEY })));
    expect((await readToken(r.body.token, keys.publicJwk))?.deviceId).toBe(DEVICE);
    expect(sentTo(0).params.increment_uses_count).toBe('false');
  });

  it('marks refunded purchases as revoked', async () => {
    const token = await freshToken();
    gumroad.mockImplementation(async () => sale({ chargebacked: true }));
    const r = await call(recheck(req({ token, licenseKey: KEY })));
    expect(r.body).toMatchObject({ error: 'revoked', revoked: true });
  });

  it('passes on invalid and unavailable', async () => {
    const token = await freshToken();
    gumroad.mockImplementation(async () => reply(404, {}));
    expect((await call(recheck(req({ token, licenseKey: KEY })))).body.error).toBe('invalid_key');
    gumroad.mockRejectedValue(new Error('offline'));
    expect((await call(recheck(req({ token, licenseKey: KEY })))).body.error).toBe('gumroad_unavailable');
  });

  it('rejects a forged token, another key, a bad body and missing config', async () => {
    const token = await freshToken();
    expect((await call(recheck(req({ token: `${token}x`, licenseKey: KEY })))).status).toBe(401);
    expect((await call(recheck(req({ token, licenseKey: 'OTHER-KEY-123' })))).status).toBe(401);
    expect((await call(recheck(req({})))).status).toBe(400);
    vi.stubEnv('GUMROAD_PRODUCT_ID', '');
    expect((await call(recheck(req({ token, licenseKey: KEY })))).status).toBe(500);
  });
});

describe('POST /api/deactivate', () => {
  it('decrements the uses count', async () => {
    const token = await freshToken();
    gumroad.mockClear();
    gumroad.mockImplementation(async () => reply(200, { success: true }));
    expect((await call(deactivate(req({ token, licenseKey: KEY })))).body).toEqual({ released: true });
    expect(sentTo(0).url).toContain('decrement_uses_count');
  });

  it('says so when it cannot free the slot', async () => {
    const token = await freshToken();
    gumroad.mockRejectedValue(new Error('down'));
    expect((await call(deactivate(req({ token, licenseKey: KEY })))).body.error).toBe('gumroad_unavailable');
    vi.stubEnv('GUMROAD_ACCESS_TOKEN', '');
    expect((await call(deactivate(req({ token, licenseKey: KEY })))).body).toEqual({ released: false });
  });

  it('requires a matching token and configuration', async () => {
    const token = await freshToken();
    expect((await call(deactivate(req({ token, licenseKey: 'OTHER-KEY-123' })))).status).toBe(401);
    expect((await call(deactivate(req('[')))).status).toBe(400);
    vi.stubEnv('GUMROAD_PRODUCT_ID', '');
    expect((await call(deactivate(req({ token, licenseKey: KEY })))).status).toBe(500);
  });
});

describe('device slots (Gumroad uses count)', () => {
  it('only activate increments; recheck never does; deactivate only decrements', async () => {
    const token = await freshToken(); // activate
    await call(recheck(req({ token, licenseKey: KEY })));
    await call(recheck(req({ token, licenseKey: KEY })));
    await call(deactivate(req({ token, licenseKey: KEY })));
    const sent = gumroad.mock.calls.map((_c, i) => sentTo(i));
    const verifies = sent.filter((c) => c.url.endsWith('/licenses/verify'));
    expect(verifies.map((c) => c.params.increment_uses_count)).toEqual(['true', 'false', 'false']);
    const decrements = sent.filter((c) => c.url.endsWith('/licenses/decrement_uses_count'));
    expect(decrements).toHaveLength(1);
    expect(decrements[0]).toMatchObject({
      method: 'PUT',
      params: { access_token: 'seller-token', product_id: 'prod_1', license_key: KEY },
    });
    expect(sent).toHaveLength(4);
  });
});

/** What Gumroad can say about a license, and what both endpoints must answer. */
const gumroadSaysNo: Array<[string, () => Response, { code: string; status: number }, { code: string; status: number }]> = [
  ['refunded', () => sale({ refunded: true }), { code: 'refunded', status: 403 }, { code: 'revoked', status: 403 }],
  ['chargebacked', () => sale({ chargebacked: true }), { code: 'refunded', status: 403 }, { code: 'revoked', status: 403 }],
  ['disputed, not won', () => sale({ disputed: true, dispute_won: false }), { code: 'refunded', status: 403 }, { code: 'revoked', status: 403 }],
  ['disputed, flags missing dispute_won', () => sale({ disputed: true }), { code: 'refunded', status: 403 }, { code: 'revoked', status: 403 }],
  ['refunded and dispute won (refund still wins)', () => sale({ refunded: true, disputed: true, dispute_won: true }), { code: 'refunded', status: 403 }, { code: 'revoked', status: 403 }],
  ['disabled key (404 with message)', () => reply(404, { success: false, message: 'This license key has been disabled.' }), { code: 'invalid_key', status: 404 }, { code: 'invalid_key', status: 404 }],
  ['disabled key (200, success false)', () => reply(200, { success: false, message: 'This license key has been disabled.' }), { code: 'invalid_key', status: 404 }, { code: 'invalid_key', status: 404 }],
  ['success but no purchase', () => reply(200, { success: true, uses: 1 }), { code: 'invalid_key', status: 404 }, { code: 'invalid_key', status: 404 }],
];

describe('Gumroad says no: activate and recheck both refuse', () => {
  it.each(gumroadSaysNo)('%s', async (_name, response, onActivate, onRecheck) => {
    const token = await freshToken(); // a good activation first, so recheck has a real token
    gumroad.mockImplementation(async () => response());
    const a = await call(activate(req(activateBody)));
    expect([a.status, a.body.error]).toEqual([onActivate.status, onActivate.code]);
    expect(a.body.token).toBeUndefined();
    const r = await call(recheck(req({ token, licenseKey: KEY })));
    expect([r.status, r.body.error]).toEqual([onRecheck.status, onRecheck.code]);
    expect(r.body.token).toBeUndefined();
    expect((r.body as unknown as { revoked?: boolean }).revoked).toBe(onRecheck.code === 'revoked' ? true : undefined);
  });

  it('still accepts a dispute the seller won, on both', async () => {
    const token = await freshToken();
    gumroad.mockImplementation(async () => sale({ disputed: true, dispute_won: true }));
    const a = await call(activate(req(activateBody)));
    const r = await call(recheck(req({ token, licenseKey: KEY })));
    expect([a.status, r.status]).toEqual([200, 200]);
    expect(await readToken(a.body.token, keys.publicJwk)).not.toBeNull();
    expect(await readToken(r.body.token, keys.publicJwk)).not.toBeNull();
  });

  it('never issues a token when Gumroad cannot be reached or answers badly', async () => {
    const token = await freshToken();
    for (const bad of [() => reply(500, {}), () => reply(429, {}), () => new Response('<html>', { status: 200 })]) {
      gumroad.mockImplementation(async () => bad());
      const a = await call(activate(req(activateBody)));
      const r = await call(recheck(req({ token, licenseKey: KEY })));
      expect([a.body.error, r.body.error]).toEqual(['gumroad_unavailable', 'gumroad_unavailable']);
      expect([a.body.token, r.body.token]).toEqual([undefined, undefined]);
    }
  });
});
