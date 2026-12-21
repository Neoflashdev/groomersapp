import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Download, RefreshCw, Share } from 'lucide-react';
import { Button } from '@/components/ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((l) => l());
  });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function useInstallPrompt() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return {
    canInstall: !!deferredPrompt,
    install: async () => {
      if (!deferredPrompt) return;
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      force((n) => n + 1);
    },
  };
}

export function InstallButton({ compact }: { compact?: boolean }) {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;
  return (
    <Button variant="primary" size={compact ? 'sm' : 'md'} onClick={install}>
      <Download size={18} aria-hidden="true" /> Install app
    </Button>
  );
}

export function IosInstallHint() {
  if (!isIos() || isStandalone()) return null;
  return (
    <p className="flex items-center gap-2 rounded-lg bg-blue-50 p-3 text-blue-950 dark:bg-blue-950/40 dark:text-blue-100">
      <Share size={18} aria-hidden="true" className="shrink-0" />
      <span>
        To install on iPhone or iPad: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </span>
    </p>
  );
}

/** Registers the service worker and shows "Update available — reload" when a new one is waiting. */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-20 md:bottom-4 z-50 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
    >
      <span>Update available</span>
      <Button size="sm" variant="primary" onClick={() => updateServiceWorker(true)}>
        <RefreshCw size={16} aria-hidden="true" /> Reload
      </Button>
      <Button size="sm" variant="ghost" className="text-inherit" onClick={() => setNeedRefresh(false)}>
        Later
      </Button>
    </div>
  );
}
