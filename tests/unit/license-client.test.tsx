import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db/db';
import { deleteAllData, ensureInitialized, updateSettings } from '@/db/repo';
import { createBackup, importBackup } from '@/features/backup/backupService';
import { parseBackup } from '@/domain/backup';
import { FeedbackProvider } from '@/components/feedback';
import { LicenseGate } from '@/license/LicenseGate';
import { LicenseSection } from '@/license/LicenseSection';
import { LicenseBanner } from '@/license/LicenseBanner';
import { DEMO_FLAG, enterDemo, exitDemo, isDemoMode } from '@/license/demo';
import {
  activate,
  deactivate,
  deviceLabel,
  getLicenseState,
  loadRecord,
  maskKey,
  recheck,
  saveRecord,
  STORAGE_KEY,
} from '@/license/license';
import { DAY_MS } from '@/license/token';
import { makeKeys, tokenFor } from './licenseKeys';

const KEY = 'AAAA1111-BBBB2222-WXYZ';
let keys: Awaited<ReturnType<typeof makeKeys>>;
let api: ReturnType<typeof vi.fn>;
let online = true;
const assign = vi.fn();

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

/** Put a licensed device in storage; `age` is how long ago the token was issued. */
async function license(age = 0, extra: object = {}) {
  const rec = await loadRecord();
  const token = await tokenFor(keys.privateJwk, rec.deviceId, {}, Date.now() - age);
  await saveRecord({ ...rec, token, licenseKey: KEY, lastCheckAt: Date.now() - age, ...extra });
}
const serverOk = async () => {
  const { deviceId } = await loadRecord();
  return reply({ token: await tokenFor(keys.privateJwk, deviceId) });
};

beforeAll(async () => {
  keys = await makeKeys();
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});
beforeEach(async () => {
  for (const t of db.tables) await t.clear();
  await ensureInitialized();
  localStorage.clear();
  sessionStorage.clear();
  online = true;
  assign.mockClear();
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  vi.stubEnv('VITE_LICENSE_PUBLIC_KEY', JSON.stringify(keys.publicJwk));
  vi.stubEnv('VITE_BUY_URL', 'https://example.com/buy');
  vi.stubEnv('VITE_SUPPORT_EMAIL', 'help@example.com');
  api = vi.fn(serverOk);
  vi.stubGlobal('fetch', api);
  vi.stubGlobal('location', { ...window.location, assign });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderGate = (child = <p>the app</p>) =>
  render(
    <MemoryRouter>
      <FeedbackProvider>
        <LicenseGate>{child}</LicenseGate>
      </FeedbackProvider>
    </MemoryRouter>,
  );

describe('license client', () => {
  it('creates one device id, stored in the database and mirrored', async () => {
    const a = await loadRecord();
    expect(a.deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).deviceId).toBe(a.deviceId);
    localStorage.clear();
    expect((await loadRecord()).deviceId).toBe(a.deviceId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(a));
    await db.table('settings').delete('license');
    expect((await loadRecord()).deviceId).toBe(a.deviceId);
    localStorage.setItem(STORAGE_KEY, '{broken');
    expect((await loadRecord()).deviceId).toBeTruthy();
  });

  it('activates and becomes active; the raw key is kept only for re-checks', async () => {
    expect(await getLicenseState()).toBe('unlicensed');
    await activate(`  ${KEY} `);
    expect(await getLicenseState()).toBe('active');
    expect((await loadRecord()).licenseKey).toBe(KEY);
    const body = JSON.parse((api.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({ licenseKey: KEY });
    expect(body.deviceLabel).toBeTruthy();
  });

  it('refuses tokens it cannot verify or that belong to another device', async () => {
    api.mockImplementation(async () => reply({ token: await tokenFor(keys.privateJwk, 'someone-else') }));
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'bad_token' });
    api.mockImplementation(async () => reply({}));
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'bad_token' });
    expect(await getLicenseState()).toBe('unlicensed');
    vi.stubEnv('VITE_LICENSE_PUBLIC_KEY', '');
    api.mockImplementation(serverOk);
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'bad_token' });
  });

  it('reports server, network and offline errors', async () => {
    api.mockImplementation(async () => reply({ error: 'device_limit', message: 'Too many' }));
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'device_limit', message: 'Too many' });
    api.mockImplementation(async () => reply({ error: 'x' }));
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'x' });
    api.mockRejectedValue(new TypeError('network'));
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'gumroad_unavailable' });
    online = false;
    await expect(activate(KEY)).rejects.toMatchObject({ code: 'offline' });
  });

  it('a successful re-check returns the device to active', async () => {
    await license(31 * DAY_MS);
    expect(await getLicenseState()).toBe('needs_recheck');
    await recheck();
    expect(await getLicenseState()).toBe('active');
  });

  it('a failed re-check keeps the old token; revocation is remembered', async () => {
    await license(31 * DAY_MS);
    api.mockImplementation(async () => reply({ error: 'gumroad_unavailable' }));
    await expect(recheck()).rejects.toThrow();
    expect(await getLicenseState()).toBe('needs_recheck');
    api.mockImplementation(async () => reply({ error: 'revoked', revoked: true }));
    await expect(recheck()).rejects.toThrow();
    expect(await getLicenseState()).toBe('revoked');
    api.mockImplementation(serverOk); // e.g. a dispute the seller later won
    await recheck();
    expect(await getLicenseState()).toBe('active');
  });

  it('notices a clock that was wound back', async () => {
    await license();
    expect(await getLicenseState(Date.now() + 5 * DAY_MS)).toBe('active');
    expect(await getLicenseState()).toBe('needs_recheck');
  });

  it('does nothing on re-check without a license', async () => {
    await recheck();
    expect(api).not.toHaveBeenCalled();
  });

  it('deactivates, keeping the device id', async () => {
    await license();
    const { deviceId } = await loadRecord();
    api.mockImplementation(async () => reply({ released: true }));
    expect(await deactivate()).toBe(true);
    expect(await getLicenseState()).toBe('unlicensed');
    expect((await loadRecord()).deviceId).toBe(deviceId);
    await license();
    api.mockImplementation(async () => reply({ released: false }));
    expect(await deactivate()).toBe(false);
  });

  it('survives "delete all data" and stays out of backups', async () => {
    await license();
    await updateSettings({ businessName: 'Suds' });
    const backup = await createBackup();
    expect(JSON.stringify(backup)).not.toContain(KEY);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await importBackup(parsed.backup, 'replace');
    localStorage.clear();
    expect(await getLicenseState()).toBe('active');
    await deleteAllData();
    localStorage.clear();
    expect(await getLicenseState()).toBe('active');
  });

  it('labels devices and masks keys', () => {
    expect(['iPad', 'iPhone', 'Android 14', 'Windows NT', 'Mac OS X', 'Linux'].map((u) => deviceLabel(u))).toEqual([
      'iPad',
      'iPhone',
      'Android device',
      'Windows computer',
      'Mac',
      'Computer',
    ]);
    expect(maskKey(KEY)).toBe('••••-WXYZ');
    expect(maskKey(null)).toBe('—');
  });
});

describe('demo mode', () => {
  it('is a session flag that reloads the app', () => {
    enterDemo();
    expect(isDemoMode()).toBe(true);
    exitDemo();
    expect(isDemoMode()).toBe(false);
    expect(assign).toHaveBeenCalledTimes(2);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isDemoMode()).toBe(false);
  });

  it('shows the banner and lets the app through without a license', () => {
    const { container, unmount } = render(<LicenseBanner />);
    expect(container).toBeEmptyDOMElement();
    unmount();
    sessionStorage.setItem(DEMO_FLAG, '1');
    renderGate(
      <>
        <LicenseBanner />
        <LicenseSection />
      </>,
    );
    expect(screen.getByTestId('demo-banner')).toHaveTextContent('data resets every time');
    expect(screen.getByRole('link', { name: 'Buy' })).toHaveAttribute('href', 'https://example.com/buy');
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter a license key' }));
    expect(assign).toHaveBeenCalledWith('/');
    expect(api).not.toHaveBeenCalled();
  });
});

describe('license screens', () => {
  const type = (value: string) => fireEvent.change(screen.getByLabelText('License key'), { target: { value } });
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('asks for a key, shows errors, then opens the app', async () => {
    renderGate();
    await screen.findByRole('heading', { name: 'Activate GroomBook' });
    expect(screen.queryByText('the app')).not.toBeInTheDocument();
    press('Activate');
    expect(screen.getByTestId('license-error')).toHaveTextContent('whole license key');
    api.mockImplementation(async () => reply({ error: 'invalid_key', message: 'Not found' }));
    type(KEY);
    press('Activate');
    await waitFor(() => expect(screen.getByTestId('license-error')).toHaveTextContent('Not found'));
    api.mockImplementation(serverOk);
    press('Activate');
    expect(await screen.findByText('the app')).toBeInTheDocument();
  });

  it('says when it is offline, and offers the demo and a backup of existing data', async () => {
    await db.owners.add({ id: 'o1' } as never);
    online = false;
    renderGate();
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activate' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Export backup' })).toBeInTheDocument();
    act(() => {
      online = true;
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument();
    press('Try the demo');
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('re-checks silently when due', async () => {
    await license(31 * DAY_MS);
    renderGate();
    expect(await screen.findByText('the app')).toBeInTheDocument();
    await waitFor(async () => expect(await getLicenseState()).toBe('active'));
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('keeps working when the silent re-check fails, and waits a day before retrying', async () => {
    await license(31 * DAY_MS);
    api.mockRejectedValue(new Error('down'));
    renderGate();
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(api).toHaveBeenCalledTimes(1);
    expect(screen.getByText('the app')).toBeInTheDocument();
  });

  it('blocks after the grace period, still exports, and Retry unlocks', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    online = false;
    await license(61 * DAY_MS);
    renderGate();
    await screen.findByRole('heading', { name: /Connect to the internet once/ });
    press('Export backup');
    expect(await screen.findByText(/Backup saved/)).toBeInTheDocument();
    press('Retry');
    await waitFor(() => expect(screen.getByTestId('license-error')).toHaveTextContent('offline'));
    online = true;
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('the app')).toBeInTheDocument();
  });

  it('shows the revoked screen with support, and can start over', async () => {
    await license(0, { revoked: true });
    renderGate();
    await screen.findByRole('heading', { name: 'This license was refunded or cancelled' });
    expect(screen.getByRole('link', { name: 'Email support' })).toHaveAttribute('href', 'mailto:help@example.com');
    press('Enter a license key');
    expect(await screen.findByRole('heading', { name: 'Activate GroomBook' })).toBeInTheDocument();
  });

  it('works without buy and support settings', async () => {
    vi.stubEnv('VITE_BUY_URL', '');
    vi.stubEnv('VITE_SUPPORT_EMAIL', '');
    renderGate();
    await screen.findByRole('heading', { name: 'Activate GroomBook' });
    expect(screen.queryByRole('link', { name: 'Buy GroomBook' })).not.toBeInTheDocument();
    expect(screen.getByText(/Contact the seller/)).toBeInTheDocument();
  });

  it('Settings shows the masked key and deactivates after confirming', async () => {
    await license();
    renderGate(<LicenseSection />);
    expect(await screen.findByTestId('license-key')).toHaveTextContent('••••-WXYZ');
    expect(screen.getByText('buyer@example.com')).toBeInTheDocument();
    press('Deactivate this device');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel', hidden: true }));
    expect(api).not.toHaveBeenCalled();
    api.mockRejectedValueOnce(new Error('down'));
    press('Deactivate this device');
    fireEvent.click(await screen.findByTestId('confirm-ok'));
    expect(await screen.findByText(/could not reach/)).toBeInTheDocument();
    api.mockImplementation(async () => reply({ released: false }));
    press('Deactivate this device');
    fireEvent.click(await screen.findByTestId('confirm-ok'));
    expect(await screen.findByRole('heading', { name: 'Activate GroomBook' })).toBeInTheDocument();
  });
});
