import { useState } from 'react';
import { formatDateTime } from '@/domain/format';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useFeedback } from '@/components/feedback';
import { exitDemo, isDemoMode } from './demo';
import { deactivate, maskKey } from './license';
import { useLicense } from './LicenseGate';

export function LicenseSection() {
  const { info, refresh } = useLicense();
  const { confirm, toast } = useFeedback();
  const [busy, setBusy] = useState(false);

  if (isDemoMode())
    return (
      <>
        <SectionTitle>License</SectionTitle>
        <Card className="space-y-3">
          <p>You are trying the demo.</p>
          <Button onClick={exitDemo}>Enter a license key</Button>
        </Card>
      </>
    );
  if (!info?.payload) return null;
  const { record, payload } = info;

  const onDeactivate = async () => {
    const ok = await confirm({
      title: 'Deactivate this device?',
      message:
        'GroomBook will ask for a license key before it opens here again. Your records stay on this device. Export a backup first from Backup & data.',
      confirmLabel: 'Deactivate',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const released = await deactivate();
      toast(released ? 'This device was deactivated' : 'Deactivated here. Ask support to free the device slot.', released ? 'success' : 'info');
      await refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not deactivate', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionTitle>License</SectionTitle>
      <Card className="space-y-3">
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2" data-testid="license-details">
          <dt className="font-medium">License key</dt>
          <dd data-testid="license-key">{maskKey(record.licenseKey)}</dd>
          <dt className="font-medium">Activated email</dt>
          <dd className="break-all">{payload.email || '—'}</dd>
          <dt className="font-medium">This device</dt>
          <dd>{record.deviceLabel}</dd>
          <dt className="font-medium">Last checked</dt>
          <dd>{record.lastCheckAt ? formatDateTime(new Date(record.lastCheckAt).toISOString()) : '—'}</dd>
        </dl>
        <Button variant="danger" onClick={onDeactivate} disabled={busy}>
          Deactivate this device
        </Button>
      </Card>
    </>
  );
}
