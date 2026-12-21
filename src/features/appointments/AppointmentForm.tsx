import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, parseISO } from 'date-fns';
import { AlertTriangle, MapPin } from 'lucide-react';
import { db } from '@/db/db';
import { createRecord, updateRecord } from '@/db/repo';
import {
  COAT_CONDITIONS,
  type Address,
  type Appointment,
  type CoatCondition,
  type PlannedPet,
} from '@/db/schema';
import { formatAddress, formatCurrency, formatDateTime, fullName, toISODate } from '@/domain/format';
import { COAT_CONDITION_LABELS } from '@/domain/pricing';
import { findOverlaps } from '@/domain/appointments';
import { hasRabiesProblem, petVaccineSummary } from '@/domain/vaccines';
import { useSettings } from '@/hooks/data';
import { Banner, Button, Card, Checkbox, PageHeader, Select, TextArea, TextInput } from '@/components/ui';
import { useFeedback } from '@/components/feedback';
import { PriceBreakdownView } from '@/features/pricing/PriceBreakdown';
import { ensurePersistence } from '@/pwa/persistence';
import { estimateDuration, estimateForPet } from './estimate';

export function AppointmentForm() {
  const { appointmentId } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { toast } = useFeedback();

  const owners = useLiveQuery(async () => (await db.owners.toArray()).filter((o) => !o.deletedAt).sort((a, b) => fullName(a).localeCompare(fullName(b))), []);
  const services = useLiveQuery(async () => (await db.services.toArray()).filter((s) => !s.deletedAt && s.active), []);
  const allAppts = useLiveQuery(async () => (await db.appointments.toArray()).filter((a) => !a.deletedAt), []);

  const [ownerId, setOwnerId] = useState(sp.get('ownerId') ?? '');
  const [plannedPets, setPlannedPets] = useState<PlannedPet[]>([]);
  const [date, setDate] = useState(sp.get('date') ?? toISODate(new Date()));
  const [time, setTime] = useState(sp.get('time') ?? '09:00');
  const [duration, setDuration] = useState<number | null>(null);
  const [durationTouched, setDurationTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const [address, setAddress] = useState<Address>({ street: '', city: '', state: '', zip: '' });
  const [loaded, setLoaded] = useState(!appointmentId);
  const [initDone, setInitDone] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const pets = useLiveQuery(
    async () => (ownerId ? (await db.pets.where('ownerId').equals(ownerId).toArray()).filter((p) => !p.deletedAt) : []),
    [ownerId],
  );
  const owner = owners?.find((o) => o.id === ownerId);
  const vaccines = useLiveQuery(
    async () => (pets?.length ? (await db.vaccines.where('petId').anyOf(pets.map((p) => p.id)).toArray()).filter((v) => !v.deletedAt) : []),
    [pets],
  );

  // Load existing appointment for editing
  useEffect(() => {
    if (!appointmentId) return;
    db.appointments.get(appointmentId).then((a) => {
      if (!a) return;
      setOwnerId(a.ownerId);
      setPlannedPets(a.plannedPets.length ? a.plannedPets : a.petIds.map((petId) => ({ petId, baseServiceId: null, addonIds: [], coatCondition: 'good' })));
      const d = parseISO(a.start);
      setDate(toISODate(d));
      setTime(format(d, 'HH:mm'));
      setDuration(a.durationMinutes);
      setDurationTouched(true);
      setNotes(a.notes);
      setIsMobile(a.isMobile);
      if (a.address) setAddress(a.address);
      setLoaded(true);
      setInitDone(true);
    });
  }, [appointmentId]);

  // New appointment: preselect pets / copy from previous / calculator values
  useEffect(() => {
    if (appointmentId || initDone || !pets || !services) return;
    const defaultBase = services.find((s) => s.category === 'base')?.id ?? null;
    const preIds = (sp.get('petIds') ?? '').split(',').filter((id) => pets.some((p) => p.id === id));
    const copyFrom = sp.get('copyFrom');
    const calcBase = sp.get('baseServiceId');
    const calcAddons = (sp.get('addonIds') ?? '').split(',').filter(Boolean);
    const calcCondition = sp.get('condition') as CoatCondition | null;
    const init = async () => {
      let base: PlannedPet[] = preIds.map((petId) => ({ petId, baseServiceId: defaultBase, addonIds: [], coatCondition: 'good' }));
      if (copyFrom) {
        const prev = await db.appointments.get(copyFrom);
        if (prev) {
          base = base.map((pp) => prev.plannedPets.find((x) => x.petId === pp.petId) ?? pp);
          const lastNotes = await db.groomNotes.where('appointmentId').equals(copyFrom).toArray();
          const summary = lastNotes
            .filter((n) => preIds.includes(n.petId))
            .map((n) => {
              const name = pets.find((p) => p.id === n.petId)?.name ?? '';
              return `Last time (${name}): ${[n.style, n.bladeOrComb].filter(Boolean).join(', ')}`;
            })
            .join('\n');
          if (summary) setNotes(summary);
        }
      }
      if (calcBase || calcAddons.length || calcCondition) {
        if (!base.length && pets.length === 1) base = [{ petId: pets[0].id, baseServiceId: defaultBase, addonIds: [], coatCondition: 'good' }];
        base = base.map((pp, i) =>
          i === 0
            ? {
                ...pp,
                baseServiceId: calcBase || pp.baseServiceId,
                addonIds: calcAddons.length ? calcAddons : pp.addonIds,
                coatCondition: calcCondition && COAT_CONDITIONS.includes(calcCondition) ? calcCondition : pp.coatCondition,
              }
            : pp,
        );
      }
      setPlannedPets(base);
      setInitDone(true);
    };
    void init();
  }, [appointmentId, initDone, pets, services, sp]);

  // Default mobile address to owner address
  useEffect(() => {
    if (isMobile && owner && !address.street && !address.city) setAddress({ ...owner.address });
  }, [isMobile, owner, address.street, address.city]);

  const autoDuration = services ? estimateDuration(plannedPets, services, settings.defaultAppointmentMinutes) : settings.defaultAppointmentMinutes;
  const effectiveDuration = durationTouched && duration ? duration : autoDuration;
  const startIso = date && time ? new Date(`${date}T${time}:00`).toISOString() : '';

  const estimates = useMemo(() => {
    if (!services || !pets) return [];
    return plannedPets.map((pp) => ({ pp, pet: pets.find((p) => p.id === pp.petId), b: estimateForPet(pp, pets.find((p) => p.id === pp.petId), services, settings) }));
  }, [plannedPets, pets, services, settings]);
  const grandTotal = estimates.reduce((s, e) => s + e.b.total, 0);

  const vaxWarnings = useMemo(() => {
    if (!pets || !vaccines) return [];
    return plannedPets
      .map((pp) => {
        const pet = pets.find((p) => p.id === pp.petId);
        const s = petVaccineSummary(vaccines.filter((v) => v.petId === pp.petId), new Date(date ? `${date}T12:00:00` : Date.now()), settings.vaccineAlertDays);
        return pet && hasRabiesProblem(s) ? `${pet.name}: rabies ${s.rabies === 'missing' ? 'missing' : 'expired'}` : null;
      })
      .filter(Boolean) as string[];
  }, [plannedPets, pets, vaccines, date, settings.vaccineAlertDays]);

  const overlaps = useMemo(
    () => (startIso && allAppts ? findOverlaps({ id: appointmentId, start: startIso, durationMinutes: effectiveDuration }, allAppts) : []),
    [startIso, allAppts, appointmentId, effectiveDuration],
  );

  if (!loaded || !owners) return null;

  const togglePet = (petId: string, on: boolean) => {
    const defaultBase = services?.find((s) => s.category === 'base')?.id ?? null;
    setPlannedPets((pp) => (on ? [...pp, { petId, baseServiceId: defaultBase, addonIds: [], coatCondition: 'good' }] : pp.filter((x) => x.petId !== petId)));
  };
  const updatePP = (petId: string, ch: Partial<PlannedPet>) => setPlannedPets((pp) => pp.map((x) => (x.petId === petId ? { ...x, ...ch } : x)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!ownerId) errs.owner = 'Choose a client';
    if (!plannedPets.length) errs.pets = 'Choose at least one pet';
    if (!date) errs.date = 'Choose a date';
    if (!time) errs.time = 'Choose a time';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ordered = (pets ?? []).filter((p) => plannedPets.some((pp) => pp.petId === p.id)).map((p) => plannedPets.find((pp) => pp.petId === p.id)!);
    const data = {
      ownerId,
      petIds: ordered.map((p) => p.petId),
      plannedPets: ordered,
      plannedServiceIds: ordered.flatMap((pp) => [pp.baseServiceId, ...pp.addonIds].filter(Boolean) as string[]),
      start: startIso,
      durationMinutes: effectiveDuration,
      notes,
      isMobile,
      address: isMobile ? address : null,
    };
    if (appointmentId) {
      await updateRecord<Appointment>('appointments', appointmentId, data);
      toast('Appointment saved');
      navigate(`/appointments/${appointmentId}`, { replace: true });
    } else {
      const a = await createRecord<Appointment>('appointments', { ...data, status: 'booked', reminderSentAt: null });
      void ensurePersistence();
      toast('Appointment booked');
      navigate(`/appointments/${a.id}`, { replace: true });
    }
  };

  const baseServices = (services ?? []).filter((s) => s.category === 'base');
  const addonServices = (services ?? []).filter((s) => s.category === 'addon');

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={appointmentId ? 'Edit appointment' : 'New appointment'} back />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4 min-w-0">
          <Card className="space-y-4">
            <Select
              id="appt-owner"
              label="Client"
              value={ownerId}
              error={errors.owner}
              onChange={(e) => {
                setOwnerId(e.target.value);
                setPlannedPets([]);
                setAddress({ street: '', city: '', state: '', zip: '' });
              }}
            >
              <option value="">Choose a client…</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {fullName(o)}
                </option>
              ))}
            </Select>
            {ownerId && (
              <fieldset>
                <legend className="mb-1 text-sm font-medium">Pets</legend>
                {pets && pets.length === 0 && <p className="text-slate-600">This client has no pets yet.</p>}
                <div className="flex flex-wrap gap-x-6">
                  {(pets ?? []).filter((p) => p.active || plannedPets.some((pp) => pp.petId === p.id)).map((p) => (
                    <Checkbox key={p.id} label={p.name} checked={plannedPets.some((pp) => pp.petId === p.id)} onChange={(v) => togglePet(p.id, v)} />
                  ))}
                </div>
                {errors.pets && <p role="alert" className="text-sm text-red-700">{errors.pets}</p>}
              </fieldset>
            )}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} required />
              <TextInput label="Time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} error={errors.time} required />
              <TextInput
                label="Length (minutes)"
                type="number"
                min={5}
                step={5}
                value={effectiveDuration}
                onChange={(e) => {
                  setDurationTouched(true);
                  setDuration(Number(e.target.value) || null);
                }}
                wrapClass="col-span-2 sm:col-span-1"
              />
            </div>
            {vaxWarnings.length > 0 && (
              <Banner tone="red" icon={<AlertTriangle />} testId="rabies-warning">
                <strong>Vaccine warning:</strong> {vaxWarnings.join('; ')}. You can still book.
              </Banner>
            )}
            {overlaps.length > 0 && (
              <Banner tone="amber" icon={<AlertTriangle />} testId="overlap-warning">
                Overlaps with {overlaps.length === 1 ? 'another appointment' : `${overlaps.length} appointments`} at{' '}
                {overlaps.map((o) => formatDateTime(o.start)).join(', ')}. You can still book.
              </Banner>
            )}
          </Card>

          {plannedPets.map((pp) => {
            const pet = pets?.find((p) => p.id === pp.petId);
            const est = estimates.find((e) => e.pp.petId === pp.petId);
            return (
              <Card key={pp.petId} className="space-y-3">
                <h2 className="text-lg font-semibold">
                  {pet?.name ?? 'Pet'} <span className="font-normal text-slate-600 dark:text-slate-400">{pet?.weightLb != null ? `${pet.weightLb} lb` : 'weight not set'}</span>
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label={`Service for ${pet?.name ?? 'pet'}`} value={pp.baseServiceId ?? ''} onChange={(e) => updatePP(pp.petId, { baseServiceId: e.target.value || null })}>
                    <option value="">No base service</option>
                    {baseServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                  <Select label={`Coat condition for ${pet?.name ?? 'pet'}`} value={pp.coatCondition} onChange={(e) => updatePP(pp.petId, { coatCondition: e.target.value as CoatCondition })}>
                    {COAT_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {COAT_CONDITION_LABELS[c]}
                      </option>
                    ))}
                  </Select>
                </div>
                {addonServices.length > 0 && (
                  <fieldset>
                    <legend className="text-sm font-medium">Add-ons</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2">
                      {addonServices.map((s) => (
                        <Checkbox
                          key={s.id}
                          label={s.name}
                          checked={pp.addonIds.includes(s.id)}
                          onChange={(v) => updatePP(pp.petId, { addonIds: v ? [...pp.addonIds, s.id] : pp.addonIds.filter((x) => x !== s.id) })}
                        />
                      ))}
                    </div>
                  </fieldset>
                )}
                {est && <PriceBreakdownView b={est.b} testId={`estimate-${pet?.name ?? pp.petId}`} />}
              </Card>
            );
          })}

          <Card className="space-y-3">
            <Checkbox label="Mobile appointment (at the client's address)" checked={isMobile} onChange={setIsMobile} />
            {isMobile && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput label="Street" wrapClass="sm:col-span-2" value={address.street} onChange={(e) => setAddress({ ...address, street: e.target.value })} />
                <TextInput label="City" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                <div className="grid grid-cols-2 gap-4">
                  <TextInput label="State" value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value.toUpperCase().slice(0, 2) })} />
                  <TextInput label="ZIP" value={address.zip} onChange={(e) => setAddress({ ...address, zip: e.target.value })} />
                </div>
                {formatAddress(address) && (
                  <p className="sm:col-span-2 flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400">
                    <MapPin size={16} aria-hidden="true" /> {formatAddress(address)}
                  </p>
                )}
              </div>
            )}
            <TextArea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20 h-fit">
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Estimate</h2>
            {estimates.length === 0 ? (
              <p className="text-slate-600 dark:text-slate-400">Choose pets and services to see the price.</p>
            ) : (
              <ul className="space-y-1">
                {estimates.map((e) => (
                  <li key={e.pp.petId} className="flex justify-between gap-2">
                    <span>{e.pet?.name}</span>
                    <span className="tabular-nums">{formatCurrency(e.b.total)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold dark:border-slate-700">
              <span>Total</span>
              <span data-testid="estimate-total" className="tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </p>
            <Button type="submit" variant="primary" block>
              {appointmentId ? 'Save appointment' : 'Book appointment'}
            </Button>
          </Card>
        </aside>
      </div>
    </form>
  );
}
