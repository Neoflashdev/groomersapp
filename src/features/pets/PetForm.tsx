import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import { createRecord, emptyPet, updateRecord } from '@/db/repo';
import { BEHAVIOR_FLAGS, type BehaviorFlag, type Pet } from '@/db/schema';
import { fullName } from '@/domain/format';
import { sizeBandFor, SIZE_BAND_LABELS } from '@/domain/pricing';
import { useSettings } from '@/hooks/data';
import { Button, Card, Checkbox, PageHeader, Select, TextArea, TextInput } from '@/components/ui';
import { PetAvatar, PhoneInput, PhotoPicker } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { ensurePersistence } from '@/pwa/persistence';

type Draft = ReturnType<typeof emptyPet>;

export const FLAG_LABELS: Record<BehaviorFlag, string> = {
  bites: 'Bites',
  nervous: 'Nervous',
  senior: 'Senior',
  muzzle: 'Needs muzzle',
  'no-dryer': 'No dryer',
  good: 'Good dog',
};

export function PetForm() {
  const { petId } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { toast } = useFeedback();
  const ownerIdParam = sp.get('ownerId') ?? '';
  const [draft, setDraft] = useState<Draft | null>(petId ? null : emptyPet(ownerIdParam, settings.defaultRebookWeeks));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ageMode, setAgeMode] = useState<'age' | 'birth'>('age');
  const owner = useLiveQuery(() => (draft?.ownerId ? db.owners.get(draft.ownerId) : undefined), [draft?.ownerId]);

  useEffect(() => {
    if (!petId) return;
    db.pets.get(petId).then((p) => {
      if (!p) return;
      const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = p;
      setDraft(rest);
      setAgeMode(p.birthDate ? 'birth' : 'age');
    });
  }, [petId]);

  // Apply default rebook weeks once settings load (new pets only)
  useEffect(() => {
    if (!petId) setDraft((d) => (d && !d.name ? { ...d, rebookIntervalWeeks: settings.defaultRebookWeeks } : d));
  }, [settings.defaultRebookWeeks, petId]);

  if (!draft) return null;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const toggleFlag = (f: BehaviorFlag, on: boolean) =>
    set('behaviorFlags', on ? [...draft.behaviorFlags, f] : draft.behaviorFlags.filter((x) => x !== f));

  const submit = async (e: FormEvent, another = false) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!draft.name.trim()) errs.name = 'Pet name is required';
    if (!draft.ownerId) errs.ownerId = 'Owner is missing';
    if (draft.weightLb !== null && (draft.weightLb < 0 || draft.weightLb > 400)) errs.weightLb = 'Enter a weight between 0 and 400 lb';
    if (!(draft.rebookIntervalWeeks >= 1 && draft.rebookIntervalWeeks <= 52)) errs.rebookIntervalWeeks = 'Enter 1 to 52 weeks';
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`pet-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    const clean: Draft = {
      ...draft,
      name: draft.name.trim(),
      birthDate: ageMode === 'birth' ? draft.birthDate || null : null,
      ageYears: ageMode === 'age' ? draft.ageYears : null,
    };
    if (petId) {
      await updateRecord<Pet>('pets', petId, clean);
      toast('Pet saved');
      navigate(`/pets/${petId}`);
    } else {
      const p = await createRecord<Pet>('pets', clean);
      void ensurePersistence();
      toast(`${p.name} added`);
      if (another) {
        setDraft(emptyPet(draft.ownerId, settings.defaultRebookWeeks));
        window.scrollTo(0, 0);
      } else navigate(`/clients/${draft.ownerId}`, { replace: true });
    }
  };

  return (
    <form onSubmit={(e) => submit(e)} noValidate>
      <PageHeader title={petId ? `Edit ${draft.name || 'pet'}` : 'New pet'} subtitle={owner ? `Owner: ${fullName(owner)}` : undefined} back />
      {errors.ownerId && <p role="alert" className="mb-2 text-red-700">{errors.ownerId}</p>}
      <Card className="space-y-4">
        <div className="flex items-center gap-4 flex-wrap">
          <PetAvatar pet={draft} size={72} />
          <PhotoPicker label={draft.photoId ? 'Change photo' : 'Add photo'} onAdded={(ids) => set('photoId', ids[0])} testId="pet-photo-input" />
          {draft.photoId && (
            <Button variant="ghost" onClick={() => set('photoId', null)}>
              Remove photo
            </Button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="pet-name" label="Name" required value={draft.name} onChange={(e) => set('name', e.target.value)} error={errors.name} />
          <Select label="Species" value={draft.species} onChange={(e) => set('species', e.target.value as Draft['species'])}>
            <option value="dog">Dog</option>
            <option value="cat">Cat</option>
          </Select>
          <TextInput label="Breed" value={draft.breed} onChange={(e) => set('breed', e.target.value)} />
          <Select label="Sex" value={draft.sex} onChange={(e) => set('sex', e.target.value as Draft['sex'])}>
            <option value="unknown">Unknown</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </Select>
          <TextInput
            id="pet-weightLb"
            label="Weight (lb)"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.1"
            value={draft.weightLb ?? ''}
            onChange={(e) => set('weightLb', e.target.value === '' ? null : Number(e.target.value))}
            error={errors.weightLb}
            hint={draft.weightLb != null ? `Size: ${SIZE_BAND_LABELS[sizeBandFor(draft.weightLb, settings.sizeBands)]}` : undefined}
          />
          <Select label="Coat type" value={draft.coatTypeId} onChange={(e) => set('coatTypeId', e.target.value)}>
            <option value="">Not set</option>
            {settings.coatTypes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="flex flex-col gap-2">
            <Select label="Age" value={ageMode} onChange={(e) => setAgeMode(e.target.value as 'age' | 'birth')}>
              <option value="age">Enter age in years</option>
              <option value="birth">Enter birth date</option>
            </Select>
            {ageMode === 'age' ? (
              <TextInput label="Age (years)" type="number" min={0} step="0.5" inputMode="decimal" value={draft.ageYears ?? ''} onChange={(e) => set('ageYears', e.target.value === '' ? null : Number(e.target.value))} />
            ) : (
              <TextInput label="Birth date" type="date" value={draft.birthDate ?? ''} onChange={(e) => set('birthDate', e.target.value || null)} />
            )}
          </div>
          <TextInput label="Color" value={draft.color} onChange={(e) => set('color', e.target.value)} />
          <TextInput label="Microchip" value={draft.microchip} onChange={(e) => set('microchip', e.target.value)} />
          <TextInput
            id="pet-rebookIntervalWeeks"
            label="Rebook every (weeks)"
            type="number"
            min={1}
            max={52}
            value={draft.rebookIntervalWeeks}
            onChange={(e) => set('rebookIntervalWeeks', Number(e.target.value))}
            error={errors.rebookIntervalWeeks}
          />
        </div>
        <Checkbox label="Spayed / neutered" checked={draft.spayedNeutered} onChange={(v) => set('spayedNeutered', v)} />
        <fieldset>
          <legend className="mb-1 font-semibold">Behavior</legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {BEHAVIOR_FLAGS.map((f) => (
              <Checkbox key={f} label={FLAG_LABELS[f]} checked={draft.behaviorFlags.includes(f)} onChange={(v) => toggleFlag(f, v)} />
            ))}
          </div>
          <TextArea label="Behavior notes" value={draft.behaviorNotes} onChange={(e) => set('behaviorNotes', e.target.value)} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">Health</legend>
          <TextInput label="Vet name" value={draft.vetName} onChange={(e) => set('vetName', e.target.value)} />
          <PhoneInput label="Vet phone" value={draft.vetPhone} onChange={(v) => set('vetPhone', v)} />
          <TextArea label="Allergies" value={draft.allergies} onChange={(e) => set('allergies', e.target.value)} />
          <TextArea label="Medications" value={draft.medications} onChange={(e) => set('medications', e.target.value)} />
          <TextArea label="Health notes" wrapClass="sm:col-span-2" value={draft.healthNotes} onChange={(e) => set('healthNotes', e.target.value)} />
        </fieldset>
        {petId && <Checkbox label="Active client pet" description="Inactive pets are hidden from rebook lists." checked={draft.active} onChange={(v) => set('active', v)} />}
      </Card>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" variant="primary">
          Save pet
        </Button>
        {!petId && (
          <Button type="button" onClick={(e) => submit(e as unknown as FormEvent, true)}>
            Save and add another
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
