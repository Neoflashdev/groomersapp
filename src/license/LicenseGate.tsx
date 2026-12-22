import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSettings } from '@/db/repo';
import { defaultSettings } from '@/domain/defaults';
import { ActivationScreen } from './ActivationScreen';
import { BlockedScreen } from './BlockedScreen';
import { isDemoMode } from './demo';
import { getLicenseInfo, recheck, type LicenseInfo } from './license';
import { DAY_MS } from './token';

const HOUR_MS = 60 * 60 * 1000;

const Ctx = createContext<{ info: LicenseInfo | null; refresh: () => Promise<void> }>({
  info: null,
  refresh: async () => {},
});
export const useLicense = () => useContext(Ctx);

/** Renders the app only for an activated device (or the demo). */
export function LicenseGate({ children }: { children: ReactNode }) {
  const demo = isDemoMode();
  const navigate = useNavigate();
  const [info, setInfo] = useState<LicenseInfo | null>(null);
  const lastAttempt = useRef(0);

  const refresh = useCallback(async () => setInfo(await getLicenseInfo()), []);

  /** Silent re-check: at most once per start and once a day while open, only when online. */
  const check = useCallback(async () => {
    const now = await getLicenseInfo();
    setInfo(now);
    const due = now.state === 'needs_recheck' || now.state === 'grace_expired';
    if (!due || !navigator.onLine || Date.now() - lastAttempt.current < DAY_MS) return;
    lastAttempt.current = Date.now();
    try {
      await recheck();
    } catch {
      /* keep the old token; the grace period covers outages */
    }
    await refresh();
  }, [refresh]);

  useEffect(() => {
    if (demo) return;
    void check();
    const timer = setInterval(() => void check(), HOUR_MS);
    const online = () =>
      void getLicenseInfo().then((i) => {
        if (i.state === 'needs_recheck') void check();
      });
    window.addEventListener('online', online);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', online);
    };
  }, [demo, check]);

  const onActivated = async () => {
    const s = await getSettings();
    // First run = the business profile was never filled in.
    const firstRun = !s.groomerName && !s.phone && s.businessName === defaultSettings(s.createdAt).businessName;
    navigate(firstRun ? '/settings' : '/', { replace: true });
    await refresh();
  };

  if (demo) return <>{children}</>;
  if (!info) return null;
  let screen = <>{children}</>;
  if (info.state === 'unlicensed') screen = <ActivationScreen onActivated={onActivated} />;
  else if (info.state === 'grace_expired' || info.state === 'revoked')
    screen = <BlockedScreen state={info.state} onChange={refresh} />;
  return <Ctx.Provider value={{ info, refresh }}>{screen}</Ctx.Provider>;
}
