import { useEffect, useState } from 'react';
import { HardDrive, RotateCcw } from 'lucide-react';
import { updateSettings } from '@/db/repo';
import type { Settings } from '@/db/schema';
import { DEFAULT_ACK_TEMPLATES, DEFAULT_TEMPLATES } from '@/domain/defaults';
import { fillTemplate, TEMPLATE_PLACEHOLDERS } from '@/domain/sms';
import { formatBytes } from '@/domain/format';
import { useSettingsLoaded } from '@/hooks/data';
import { getStorageInfo, requestPersistence, type StorageInfo } from '@/lib/storage';
import { Badge, Button, Card, PageHeader, SectionTitle, Select, TextArea, TextInput } from '@/components/ui';
import { PhoneInput } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { InstallButton, IosInstallHint } from '@/pwa/pwa';
import { APP_NAME, APP_VERSION } from '@/config';
import { LicenseSection } from '@/license/LicenseSection';

const SAMPLE = {
  ownerFirstName: 'Jamie',
  petName: 'Biscuit',
  petNames: 'Biscuit and Maple',
  date: '06/14/2026',
  time: '10:00 AM',
  weeksSince: 7,
};

export function SettingsPage() {
  const loaded = useSettingsLoaded();
  const { toast } = useFeedback();
  const [s, setS] = useState<Settings | null>(null);
  const [storage, setStorage] = useState<StorageInfo | null>(null);

  useEffect(() => {
    if (loaded && !s) setS(loaded);
  }, [loaded, s]);
  useEffect(() => {
    void getStorageInfo().then(setStorage);
  }, []);

  if (!s) return null;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const setTpl = (k: keyof Settings['reminderTemplates'], v: string) => setS({ ...s, reminderTemplates: { ...s.reminderTemplates, [k]: v } });
  const setAck = (k: keyof Settings['ackTemplates'], v: string) => setS({ ...s, ackTemplates: { ...s.ackTemplates, [k]: v } });

  const save = async () => {
    const { lastBackupAt: _lb, persistRequested: _pr, ...rest } = s;
    await updateSettings({
      ...rest,
      defaultRebookWeeks: Math.min(52, Math.max(1, Math.round(s.defaultRebookWeeks) || 6)),
      vaccineAlertDays: Math.min(365, Math.max(0, Math.round(s.vaccineAlertDays) || 0)),
      defaultAppointmentMinutes: Math.max(5, Math.round(s.defaultAppointmentMinutes) || 60),
    });
    toast('Settings saved');
  };
  const sample = { ...SAMPLE, businessName: s.businessName, groomerName: s.groomerName, phone: s.phone };

  return (
    <div>
      <PageHeader title="Settings" actions={<Button variant="primary" onClick={save}>Save settings</Button>} />

      <SectionTitle>Business profile</SectionTitle>
      <Card className="grid gap-4 sm:grid-cols-2">
        <TextInput label="Business name" value={s.businessName} onChange={(e) => set('businessName', e.target.value)} />
        <TextInput label="Groomer name" value={s.groomerName} onChange={(e) => set('groomerName', e.target.value)} />
        <PhoneInput label="Business phone" value={s.phone} onChange={(v) => set('phone', v)} />
        <TextInput label="Business email" type="email" value={s.email} onChange={(e) => set('email', e.target.value)} />
        <TextInput label="Street" wrapClass="sm:col-span-2" value={s.address.street} onChange={(e) => set('address', { ...s.address, street: e.target.value })} />
        <TextInput label="City" value={s.address.city} onChange={(e) => set('address', { ...s.address, city: e.target.value })} />
        <div className="grid grid-cols-2 gap-4">
          <TextInput label="State" value={s.address.state} onChange={(e) => set('address', { ...s.address, state: e.target.value.toUpperCase().slice(0, 2) })} />
          <TextInput label="ZIP" value={s.address.zip} onChange={(e) => set('address', { ...s.address, zip: e.target.value })} />
        </div>
      </Card>

      <SectionTitle>Appearance & defaults</SectionTitle>
      <Card className="grid gap-4 sm:grid-cols-2">
        <Select label="Theme" value={s.theme} onChange={(e) => set('theme', e.target.value as Settings['theme'])}>
          <option value="system">Match my device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </Select>
        <TextInput label="Default rebook interval (weeks)" type="number" min={1} max={52} value={s.defaultRebookWeeks} onChange={(e) => set('defaultRebookWeeks', Number(e.target.value))} />
        <TextInput label="Vaccine alert window (days)" type="number" min={0} max={365} value={s.vaccineAlertDays} onChange={(e) => set('vaccineAlertDays', Number(e.target.value))} />
        <TextInput label="Default appointment length (minutes)" type="number" min={5} step={5} value={s.defaultAppointmentMinutes} onChange={(e) => set('defaultAppointmentMinutes', Number(e.target.value))} />
        <TextInput label="Time zone" value={s.timezone} onChange={(e) => set('timezone', e.target.value)} hint="Set from your device. Dates use your device's clock." />
      </Card>

      <SectionTitle>Reminder text templates</SectionTitle>
      <Card className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Placeholders: {TEMPLATE_PLACEHOLDERS.map((p) => `{${p}}`).join(' ')}
        </p>
        {(['rebook', 'appointment', 'vaccine'] as const).map((k) => (
          <div key={k} className="space-y-1">
            <TextArea
              id={`tpl-${k}`}
              label={k === 'rebook' ? 'Rebook reminder' : k === 'appointment' ? 'Appointment reminder' : 'Vaccine update request'}
              rows={3}
              value={s.reminderTemplates[k]}
              onChange={(e) => setTpl(k, e.target.value)}
            />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              <span className="font-medium">Preview:</span> {fillTemplate(s.reminderTemplates[k], sample)}
            </p>
            <Button size="sm" variant="ghost" onClick={() => setTpl(k, DEFAULT_TEMPLATES[k])}>
              <RotateCcw size={14} aria-hidden="true" /> Reset to default
            </Button>
          </div>
        ))}
      </Card>

      <SectionTitle>Acknowledgment templates</SectionTitle>
      <Card className="space-y-4">
        {(['matting', 'behavior', 'health', 'general'] as const).map((k) => (
          <div key={k}>
            <TextArea label={`${k.charAt(0).toUpperCase()}${k.slice(1)}`} rows={3} value={s.ackTemplates[k]} onChange={(e) => setAck(k, e.target.value)} />
            <Button size="sm" variant="ghost" onClick={() => setAck(k, DEFAULT_ACK_TEMPLATES[k])}>
              <RotateCcw size={14} aria-hidden="true" /> Reset to default
            </Button>
          </div>
        ))}
      </Card>

      <SectionTitle>Receipts & forms</SectionTitle>
      <Card className="space-y-4">
        <TextArea label="Receipt footer" value={s.receiptFooter} onChange={(e) => set('receiptFooter', e.target.value)} />
        <TextArea label="Policies (printed on the consent form)" rows={8} value={s.policiesText} onChange={(e) => set('policiesText', e.target.value)} />
      </Card>

      <SectionTitle>Storage</SectionTitle>
      <Card className="space-y-3">
        {storage?.supported ? (
          <>
            <p className="flex items-center gap-2">
              <HardDrive size={18} aria-hidden="true" />
              Using <strong data-testid="storage-usage">{formatBytes(storage.usage)}</strong> of {formatBytes(storage.quota)} ({storage.percent.toFixed(1)}%)
            </p>
            {storage.percent > 80 && <Badge tone="red">Storage almost full — export a backup and remove old photos</Badge>}
            <p data-testid="persist-status">
              Protected storage:{' '}
              {storage.persisted ? <Badge tone="green">Granted</Badge> : <Badge tone="amber">Not granted</Badge>}
            </p>
            {!storage.persisted && (
              <Button
                onClick={async () => {
                  const r = await requestPersistence();
                  setStorage(await getStorageInfo());
                  toast(r ? 'Protected storage granted' : 'The browser did not grant protected storage. Installing the app usually helps.', r ? 'success' : 'info');
                }}
              >
                Request protected storage
              </Button>
            )}
          </>
        ) : (
          <p>Storage information is not available in this browser.</p>
        )}
      </Card>

      <LicenseSection />

      <SectionTitle>App</SectionTitle>
      <Card className="space-y-3">
        <p>
          {APP_NAME} version <span data-testid="app-version">{APP_VERSION}</span>
        </p>
        <InstallButton />
        <IosInstallHint />
      </Card>
      <div className="mt-4">
        <Button variant="primary" onClick={save}>
          Save settings
        </Button>
      </div>
    </div>
  );
}
