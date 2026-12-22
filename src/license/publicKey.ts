/**
 * PUBLIC half of the license signing key. Safe to commit.
 * Run `node scripts/gen-license-keys.mjs`, paste the public JWK here, and put the
 * private one in the Vercel env var LICENSE_SIGNING_PRIVATE_KEY.
 *
 * VITE_LICENSE_PUBLIC_KEY (build time) overrides it; the e2e tests use that with a throwaway key.
 */
const COMMITTED_KEY: JsonWebKey | null = {
  kty: 'EC',
  crv: 'P-256',
  x: 'cE_wYJ-mbl8r9-Mnl_CwEIlez4CMBaKkZg_4PxOJxpk',
  y: '4iPobYvek_2qBp6vcitkr7inloEbwj_HGcbCCPtjizw',
};

export function publicKey(): JsonWebKey | null {
  const override = import.meta.env.VITE_LICENSE_PUBLIC_KEY as string | undefined;
  return override ? (JSON.parse(override) as JsonWebKey) : COMMITTED_KEY;
}
