import { useState } from 'react';
import { Button } from '@/components/ui';
import { ExportBackupButton } from './ExportBackupButton';
import { clearLicense, recheck } from './license';
import { ErrorText, LicenseShell, SupportLink } from './Shell';

export function BlockedScreen({ state, onChange }: { state: 'grace_expired' | 'revoked'; onChange: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revoked = state === 'revoked';

  const retry = async () => {
    setBusy(true);
    setError(null);
    try {
      await recheck();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check the license.');
    }
    await onChange();
    setBusy(false);
  };

  return (
    <LicenseShell title={revoked ? 'This license was refunded or cancelled' : 'Connect to the internet once to confirm your license'}>
      <p>
        {revoked
          ? 'GroomBook can no longer be used with this key. Your client records are still on this device, and you can save a copy.'
          : 'It has been a while since GroomBook could check your license. Your client records are safe on this device.'}
      </p>
      {error && <ErrorText>{error}</ErrorText>}
      <Button variant="primary" block disabled={busy} onClick={retry}>
        {busy ? 'Checking…' : revoked ? 'Check again' : 'Retry'}
      </Button>
      <ExportBackupButton />
      <Button
        variant="ghost"
        block
        onClick={async () => {
          await clearLicense();
          await onChange();
        }}
      >
        Enter a license key
      </Button>
      <SupportLink />
    </LicenseShell>
  );
}
