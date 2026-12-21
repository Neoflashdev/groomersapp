import { useEffect } from 'react';
import { useSettingsLoaded } from '@/hooks/data';

export function applyTheme(theme: 'light' | 'dark' | 'system') {
  const dark =
    theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', !!dark);
  try {
    localStorage.setItem('gb-theme', theme);
  } catch {
    /* ignore */
  }
}

export function ThemeController() {
  const s = useSettingsLoaded();
  const theme = s?.theme ?? 'system';
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const l = () => applyTheme('system');
    mq?.addEventListener?.('change', l);
    return () => mq?.removeEventListener?.('change', l);
  }, [theme]);
  return null;
}
