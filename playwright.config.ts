import { defineConfig, devices } from '@playwright/test';
import { generateKeyPairSync } from 'node:crypto';

const PORT = 4173;

// A throwaway license key pair per run. Workers inherit it from this process; nothing is written to disk.
if (!process.env.E2E_LICENSE_PRIVATE) {
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  process.env.E2E_LICENSE_PRIVATE = JSON.stringify(pair.privateKey.export({ format: 'jwk' }));
  process.env.E2E_LICENSE_PUBLIC = JSON.stringify(pair.publicKey.export({ format: 'jwk' }));
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-US',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-pixel7', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Built into dist-e2e so a bundle holding the test key can never be deployed by mistake.
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: {
      ...(process.env as Record<string, string>),
      VITE_LICENSE_PUBLIC_KEY: process.env.E2E_LICENSE_PUBLIC!,
      VITE_SUPPORT_EMAIL: 'support@example.com',
      VITE_BUY_URL: 'https://example.com/buy',
    },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
