import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { createRecord, softDelete, updateRecord, updateSettings, uuid } from '@/db/repo';
import { SIZE_BANDS, type CoatType, type Service, type Settings, type Surcharge } from '@/db/schema';
import { formatCurrency, formatDuration } from '@/domain/format';
import { SIZE_BAND_LABELS } from '@/domain/pricing';
import { useServices, useSettingsLoaded } from '@/hooks/data';
import { Badge, Button, Card, Checkbox, Modal, PageHeader, SectionTitle, Select, TextInput } from '@/components/ui';
import { MoneyInput } from '@/components/shared';
import { useFeedback } from '@/components/feedback';

type ServiceDraft = Omit<Service, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
const emptyService = (category: 'base' | 'addon'): ServiceDraft => ({
  name: '',
  category,
  priceBySize: category === 'base' ? { small: 0, medium: 0, large: 0, xl: 0 } : null,
  flatPrice: category === 'base' ? null : 0,
  durationMinutes: category === 'base' ? 60 : 10,
  active: true,
});

function priceLabel(s: Service) {
  if (s.priceBySize) return SIZE_BANDS.map((b) => `${SIZE_BAND_LABELS[b]} ${formatCurrency(s.priceBySize![b])}`).join(' · ');
  return formatCurrency(s.flatPrice ?? 0);
}

function ServiceEditor({ service, initial, onClose }: { service: Service | null; initial: ServiceDraft; onClose: () => void }) {
  const [d, setD] = useState<ServiceDraft>(initial);
  const [err, setErr] = useState<string | null>(null);
  const { toast } = useFeedback();
  const bySize = !!d.priceBySize;
  const save = async () => {
    if (!d.name.trim()) {
      setErr('Name is required');
      return;
    }
    const data = { ...d, name: d.name.trim() };
    if (service) await updateRecord<Service>('services', service.id, data);
    else await createRecord<Service>('services', data);
    toast('Service saved');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={service ? 'Edit service' : 'New service'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Save service
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextInput label="Name" value={d.name} error={err} onChange={(e) => setD({ ...d, name: e.target.value })} />
        <Select label="Type" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as 'base' | 'addon' })}>
          <option value="base">Base service</option>
          <option value="addon">Add-on</option>
        </Select>
        <Select
          label="Price"
          value={bySize ? 'size' : 'flat'}
          onChange={(e) =>
            setD(
              e.target.value === 'size'
                ? { ...d, priceBySize: { small: d.flatPrice ?? 0, medium: d.flatPrice ?? 0, large: d.flatPrice ?? 0, xl: d.flatPrice ?? 0 }, flatPrice: null }
                : { ...d, priceBySize: null, flatPrice: d.priceBySize?.small ?? 0 },
            )
          }
        >
          <option value="size">Price by size</option>
          <option value="flat">Flat price</option>
        </Select>
        {bySize ? (
          <div className="grid grid-cols-2 gap-4">
            {SIZE_BANDS.map((b) => (
              <MoneyInput key={b} label={SIZE_BAND_LABELS[b]} cents={d.priceBySize![b]} onChange={(c) => setD({ ...d, priceBySize: { ...d.priceBySize!, [b]: c } })} />
            ))}
          </div>
        ) : (
          <MoneyInput label="Flat price" cents={d.flatPrice ?? 0} onChange={(c) => setD({ ...d, flatPrice: c })} />
        )}
        <TextInput label="Duration (minutes)" type="number" min={0} step={5} value={d.durationMinutes} onChange={(e) => setD({ ...d, durationMinutes: Math.max(0, Number(e.target.value) || 0) })} />
        <Checkbox label="Active (shown when booking)" checked={d.active} onChange={(v) => setD({ ...d, active: v })} />
      </div>
    </Modal>
  );
}

function SurchargeEditor({ label, value, onChange }: { label: string; value: Surcharge; onChange: (s: Surcharge) => void }) {
  return (
    <fieldset className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2">
      <legend className="mb-1 font-medium">{label}</legend>
      <Select label={`${label} type`} value={value.mode} onChange={(e) => onChange({ mode: e.target.value as Surcharge['mode'], value: 0 })}>
        <option value="flat">$ amount</option>
        <option value="percent">% of base price</option>
      </Select>
      {value.mode === 'flat' ? (
        <MoneyInput label={`${label} amount`} cents={value.value} onChange={(c) => onChange({ ...value, value: c })} />
      ) : (
        <TextInput label={`${label} percent`} type="number" min={0} value={value.value} onChange={(e) => onChange({ ...value, value: Math.max(0, Number(e.target.value) || 0) })} />
      )}
    </fieldset>
  );
}

export function ServicesSettings() {
  const services = useServices();
  const loaded = useSettingsLoaded();
  const { toast } = useFeedback();
  const [editing, setEditing] = useState<{ service: Service | null; initial: ServiceDraft } | null>(null);
  const [p, setP] = useState<Pick<Settings, 'sizeBands' | 'coatTypes' | 'mattingSurcharges' | 'roundTo'> | null>(null);
  const [bandError, setBandError] = useState<string | null>(null);

  useEffect(() => {
    if (loaded && !p) setP({ sizeBands: loaded.sizeBands, coatTypes: loaded.coatTypes, mattingSurcharges: loaded.mattingSurcharges, roundTo: loaded.roundTo });
  }, [loaded, p]);

  if (!services || !p) return null;
  const savePricing = async () => {
    const b = p.sizeBands;
    if (!(b.smallMax > 0 && b.smallMax < b.mediumMax && b.mediumMax < b.largeMax)) {
      setBandError('Each size must start above the one before it.');
      return;
    }
    if (p.coatTypes.some((c) => !c.name.trim())) {
      toast('Every coat type needs a name', 'error');
      return;
    }
    setBandError(null);
    await updateSettings(p);
    toast('Pricing settings saved');
  };
  const sorted = [...services].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return (
    <div>
      <PageHeader title="Services & pricing" />
      <SectionTitle
        action={
          <div className="flex gap-2 flex-wrap">
            <Button variant="primary" onClick={() => setEditing({ service: null, initial: emptyService('base') })}>
              <Plus size={18} aria-hidden="true" /> Service
            </Button>
            <Button onClick={() => setEditing({ service: null, initial: emptyService('addon') })}>
              <Plus size={18} aria-hidden="true" /> Add-on
            </Button>
          </div>
        }
      >
        Price list
      </SectionTitle>
      <ul className="space-y-2" data-testid="service-list">
        {sorted.map((s) => (
          <li key={s.id}>
            <Card className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {s.name} <Badge tone={s.category === 'base' ? 'teal' : 'gray'}>{s.category === 'base' ? 'Service' : 'Add-on'}</Badge>{' '}
                  {!s.active && <Badge>Inactive</Badge>}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {priceLabel(s)} · {formatDuration(s.durationMinutes)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  aria-label={`Edit ${s.name}`}
                  onClick={() => {
                    const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = s;
                    setEditing({ service: s, initial: rest });
                  }}
                >
                  <Pencil size={18} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  aria-label={`Delete ${s.name}`}
                  onClick={async () => {
                    await softDelete('services', s.id);
                    toast(`${s.name} deleted`);
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <SectionTitle>Size bands (lb)</SectionTitle>
      <Card className="space-y-3">
        <p className="text-slate-600 dark:text-slate-400">Small is under the first number. XL is the last number and up.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextInput id="band-medium" label="Medium starts at (lb)" type="number" min={1} value={p.sizeBands.smallMax} onChange={(e) => setP({ ...p, sizeBands: { ...p.sizeBands, smallMax: Number(e.target.value) } })} />
          <TextInput id="band-large" label="Large starts at (lb)" type="number" min={1} value={p.sizeBands.mediumMax} onChange={(e) => setP({ ...p, sizeBands: { ...p.sizeBands, mediumMax: Number(e.target.value) } })} />
          <TextInput id="band-xl" label="XL starts at (lb)" type="number" min={1} value={p.sizeBands.largeMax} onChange={(e) => setP({ ...p, sizeBands: { ...p.sizeBands, largeMax: Number(e.target.value) } })} />
        </div>
        {bandError && <p role="alert" className="text-red-700 dark:text-red-400">{bandError}</p>}
      </Card>

      <SectionTitle
        action={
          <Button size="sm" onClick={() => setP({ ...p, coatTypes: [...p.coatTypes, { id: uuid(), name: '', percent: 0 }] })}>
            <Plus size={16} aria-hidden="true" /> Coat type
          </Button>
        }
      >
        Coat type adjustments
      </SectionTitle>
      <Card className="space-y-3">
        {p.coatTypes.map((c: CoatType, i) => (
          <div key={c.id} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
            <TextInput label={`Coat type ${i + 1}`} value={c.name} onChange={(e) => setP({ ...p, coatTypes: p.coatTypes.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) })} />
            <TextInput label="Adjust %" type="number" value={c.percent} onChange={(e) => setP({ ...p, coatTypes: p.coatTypes.map((x) => (x.id === c.id ? { ...x, percent: Number(e.target.value) || 0 } : x)) })} />
            <Button variant="ghost" aria-label={`Remove coat type ${c.name || i + 1}`} onClick={() => setP({ ...p, coatTypes: p.coatTypes.filter((x) => x.id !== c.id) })}>
              <Trash2 size={18} aria-hidden="true" />
            </Button>
          </div>
        ))}
      </Card>

      <SectionTitle>Matting surcharges</SectionTitle>
      <Card className="space-y-4">
        <SurchargeEditor label="Light matting" value={p.mattingSurcharges.light_matting} onChange={(s) => setP({ ...p, mattingSurcharges: { ...p.mattingSurcharges, light_matting: s } })} />
        <SurchargeEditor label="Moderate matting" value={p.mattingSurcharges.moderate_matting} onChange={(s) => setP({ ...p, mattingSurcharges: { ...p.mattingSurcharges, moderate_matting: s } })} />
        <SurchargeEditor label="Severe matting" value={p.mattingSurcharges.severe_matting} onChange={(s) => setP({ ...p, mattingSurcharges: { ...p.mattingSurcharges, severe_matting: s } })} />
      </Card>

      <SectionTitle>Rounding</SectionTitle>
      <Card>
        <Select label="Round totals to" value={p.roundTo} onChange={(e) => setP({ ...p, roundTo: Number(e.target.value) as 0 | 1 | 5 })}>
          <option value={0}>No rounding (exact cents)</option>
          <option value={1}>Nearest $1</option>
          <option value={5}>Nearest $5</option>
        </Select>
      </Card>
      <div className="mt-4">
        <Button variant="primary" onClick={savePricing}>
          Save pricing settings
        </Button>
      </div>

      {editing && <ServiceEditor service={editing.service} initial={editing.initial} onClose={() => setEditing(null)} />}
    </div>
  );
}
