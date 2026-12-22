// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { newPayload, readToken, signToken, sha256Hex, toBase64Url, fromBase64Url, DAY_MS } from '@/license/token';
import { computeState } from '@/license/state';
import { makeKeys } from './licenseKeys';

const NOW = Date.UTC(2026, 5, 1);
const PRIVATE_MEMBER = /\\?"d\\?"\s*:\s*\\?"[A-Za-z0-9_-]{20,}/;

describe('activation token', () => {
  it('signs and verifies a round trip', async () => {
    const k = await makeKeys();
    const payload = newPayload(await sha256Hex('KEY-12345678'), 'dev-1', 'a@example.com', NOW);
    const token = await signToken(payload, k.privateJwk);
    expect(await readToken(token, k.publicJwk)).toEqual(payload);
    expect(payload.recheckAfter - NOW).toBe(30 * DAY_MS);
    expect(payload.graceUntil - NOW).toBe(60 * DAY_MS);
  });

  it('rejects a tampered payload, tampered signature, wrong key and junk', async () => {
    const k = await makeKeys();
    const other = await makeKeys();
    const token = await signToken(newPayload('h', 'dev-1', '', NOW), k.privateJwk);
    const [body, sig] = token.split('.');
    const edited = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    edited.graceUntil += 1000 * DAY_MS;
    const forged = toBase64Url(new TextEncoder().encode(JSON.stringify(edited)));
    expect(await readToken(`${forged}.${sig}`, k.publicJwk)).toBeNull();
    const bytes = fromBase64Url(sig);
    bytes[0] ^= 1;
    expect(await readToken(`${body}.${toBase64Url(bytes)}`, k.publicJwk)).toBeNull();
    expect(await readToken(token, other.publicJwk)).toBeNull();
    for (const junk of ['', 'abc', `${token}.x`, 'a.b']) expect(await readToken(junk, k.publicJwk)).toBeNull();
  });
});

describe('license state machine', () => {
  const p = newPayload('h', 'd', '', NOW);
  const at = (now: number, extra: { revoked?: boolean; lastSeenAt?: number } = {}) => computeState(p, extra, now);

  it('has no token → unlicensed, even if marked revoked', () => {
    expect(computeState(null, {}, NOW)).toBe('unlicensed');
    expect(computeState(null, { revoked: true }, NOW)).toBe('unlicensed');
  });
  it('is active up to and including recheckAfter', () => {
    expect(at(NOW)).toBe('active');
    expect(at(p.recheckAfter)).toBe('active');
  });
  it('needs a recheck after recheckAfter, through graceUntil', () => {
    expect(at(p.recheckAfter + 1)).toBe('needs_recheck');
    expect(at(p.graceUntil)).toBe('needs_recheck');
  });
  it('expires after graceUntil', () => {
    expect(at(p.graceUntil + 1)).toBe('grace_expired');
  });
  it('revoked wins over time', () => {
    expect(at(NOW, { revoked: true })).toBe('revoked');
    expect(at(p.graceUntil + 1, { revoked: true })).toBe('revoked');
  });
  it('treats a clock set back more than a day as needs_recheck', () => {
    expect(at(NOW, { lastSeenAt: NOW + DAY_MS })).toBe('active');
    expect(at(NOW, { lastSeenAt: NOW + DAY_MS + 1 })).toBe('needs_recheck');
  });
  it('does not let a rewound clock undo an expired grace period', () => {
    expect(at(NOW, { lastSeenAt: p.graceUntil + 1 })).toBe('grace_expired');
  });
});

describe('repository secrets', () => {
  it('contains no private JWK', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && existsSync(f) && !/\.(png|jpg|ico)$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => PRIVATE_MEMBER.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('the detector does catch a real private key', async () => {
    const k = await makeKeys();
    expect(JSON.stringify(k.privateJwk)).toMatch(PRIVATE_MEMBER);
  });
});
