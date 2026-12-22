import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { db } from '@/db/db';
import { Button, TextInput } from '@/components/ui';
import { useFeedback } from '@/components/feedback';
import { enterDemo } from './demo';
import { ExportBackupButton } from './ExportBackupButton';
import { activate } from './license';
import { buyUrl, ErrorText, LicenseShell, SupportLink } from './Shell';

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function ActivationScreen({ onActivated }: { onActivated: () => Promise<void> }) {
  const { toast } = useFeedback();
  const online = useOnline();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasData, setHasData] = useState(false);

  useEffect(() => {
    void db.owners.count().then((n) => setHasData(n > 0));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (key.trim().length < 8) {
      setError('Enter the whole license key from your Gumroad receipt.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await activate(key);
      toast('GroomBook is activated. Thank you!');
      await onActivated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed. Please try again.');
      setBusy(false);
    }
  };

  return (
    <LicenseShell title="Activate GroomBook">
      <p>Enter your license key once. After that GroomBook works without internet.</p>
      {!online && <ErrorText>You are offline. Activation needs an internet connection.</ErrorText>}
      <form onSubmit={submit} className="space-y-3" noValidate>
        <TextInput
          label="License key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={100}
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" variant="primary" block disabled={busy || !online}>
          {busy && <Loader2 size={18} aria-hidden="true" className="animate-spin" />}
          {busy ? 'Activating…' : 'Activate'}
        </Button>
      </form>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium underline">Where do I find my key?</summary>
        <p className="text-slate-700 dark:text-slate-300">
          It is in the receipt email Gumroad sent you after you bought GroomBook, and in your Gumroad library
          (gumroad.com/library) next to the product.
        </p>
      </details>
      {buyUrl() && (
        <p>
          No key yet?{' '}
          <a className="inline-flex min-h-11 items-center font-medium underline" href={buyUrl()} target="_blank" rel="noreferrer">
            Buy GroomBook
          </a>
        </p>
      )}
      <Button block onClick={enterDemo}>
        Try the demo
      </Button>
      {hasData && (
        <div className="space-y-2">
          <p>Your client records are still on this device. You can save a copy at any time.</p>
          <ExportBackupButton />
        </div>
      )}
      <SupportLink />
    </LicenseShell>
  );
}
