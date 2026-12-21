import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus } from 'lucide-react';
import { COAT_CONDITIONS, SIZE_BANDS, type CoatCondition, type SizeBand } from '@/db/schema';
import { calculatePrice, COAT_CONDITION_LABELS, SIZE_BAND_LABELS, sizeBandRangeLabel } from '@/domain/pricing';
import { useServices, useSettings } from '@/hooks/data';
import { Button, Card, Checkbox, PageHeader, Select, TextInput } from '@/components/ui';
import { PriceBreakdownView } from './PriceBreakdown';

export function Calculator() {
  const settings = useSettings();
  const services = (useServices() ?? []).filter((s) => s.active);
  const navigate = useNavigate();
  const [mode, setMode] = useState<'weight' | 'size'>('weight');
  const [weight, setWeight] = useState<string>('');
  const [band, setBand] = useState<SizeBand>('medium');
  const [coat, setCoat] = useState('');
  const [condition, setCondition] = useState<CoatCondition>('good');
  const [baseId, setBaseId] = useState<string | null>(null);
  const [addonIds, setAddonIds] = useState<string[]>([]);

  const bases = services.filter((s) => s.category === 'base');
  const addons = services.filter((s) => s.category === 'addon');
  const effectiveBase = baseId ?? bases[0]?.id ?? '';
  const b = calculatePrice(
    {
      weightLb: mode === 'weight' && weight !== '' ? Number(weight) : null,
      sizeBand: mode === 'size' ? band : weight === '' ? band : null,
      coatTypeId: coat,
      condition,
      baseService: services.find((s) => s.id === effectiveBase) ?? null,
      addons: addonIds.map((id) => services.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s),
    },
    settings,
  );

  const useIt = () => {
    const q = new URLSearchParams();
    if (effectiveBase) q.set('baseServiceId', effectiveBase);
    if (addonIds.length) q.set('addonIds', addonIds.join(','));
    q.set('condition', condition);
    navigate(`/appointments/new?${q.toString()}`);
  };

  return (
    <div>
      <PageHeader title="Price calculator" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <Select label="Size by" value={mode} onChange={(e) => setMode(e.target.value as 'weight' | 'size')}>
            <option value="weight">Weight</option>
            <option value="size">Size band</option>
          </Select>
          {mode === 'weight' ? (
            <TextInput id="calc-weight" label="Weight (lb)" type="number" min={0} step="0.1" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} hint={`Size: ${SIZE_BAND_LABELS[b.sizeBand]} (${sizeBandRangeLabel(b.sizeBand, settings.sizeBands)})`} />
          ) : (
            <Select label="Size band" value={band} onChange={(e) => setBand(e.target.value as SizeBand)}>
              {SIZE_BANDS.map((s) => (
                <option key={s} value={s}>
                  {SIZE_BAND_LABELS[s]} ({sizeBandRangeLabel(s, settings.sizeBands)})
                </option>
              ))}
            </Select>
          )}
          <Select label="Service" id="calc-service" value={effectiveBase} onChange={(e) => setBaseId(e.target.value)}>
            {bases.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="">No base service</option>
          </Select>
          <Select label="Coat type" id="calc-coat" value={coat} onChange={(e) => setCoat(e.target.value)}>
            <option value="">Not set (+0%)</option>
            {settings.coatTypes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.percent >= 0 ? '+' : ''}
                {c.percent}%)
              </option>
            ))}
          </Select>
          <Select label="Coat condition" id="calc-condition" value={condition} onChange={(e) => setCondition(e.target.value as CoatCondition)}>
            {COAT_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {COAT_CONDITION_LABELS[c]}
              </option>
            ))}
          </Select>
          <fieldset>
            <legend className="text-sm font-medium">Add-ons</legend>
            {addons.map((s) => (
              <Checkbox key={s.id} label={s.name} checked={addonIds.includes(s.id)} onChange={(v) => setAddonIds(v ? [...addonIds, s.id] : addonIds.filter((x) => x !== s.id))} />
            ))}
          </fieldset>
        </Card>
        <div className="space-y-3 lg:sticky lg:top-20 h-fit">
          <Card>
            <h2 className="mb-2 text-lg font-semibold">Breakdown</h2>
            <PriceBreakdownView b={b} testId="calc" />
          </Card>
          <Button variant="primary" block onClick={useIt}>
            <CalendarPlus size={18} aria-hidden="true" /> Use in appointment
          </Button>
        </div>
      </div>
    </div>
  );
}
