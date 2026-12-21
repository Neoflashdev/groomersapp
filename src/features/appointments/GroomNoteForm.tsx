import { useState } from 'react';
import { createRecord, updateRecord } from '@/db/repo';
import { COAT_CONDITIONS, type CoatCondition, type GroomNote, type Pet } from '@/db/schema';
import { COAT_CONDITION_LABELS } from '@/domain/pricing';
import { Button, Select, TextArea, TextInput } from '@/components/ui';
import { PhotoPicker, PhotoThumb } from '@/components/shared';
import { useFeedback } from '@/components/feedback';

export function GroomNoteForm({
  appointmentId,
  pet,
  note,
  defaultCondition,
  onDone,
}: {
  appointmentId: string;
  pet: Pet;
  note: GroomNote | undefined;
  defaultCondition: CoatCondition;
  onDone: () => void;
}) {
  const { toast } = useFeedback();
  const [d, setD] = useState({
    style: note?.style ?? '',
    bladeOrComb: note?.bladeOrComb ?? '',
    coatCondition: note?.coatCondition ?? defaultCondition,
    behaviorDuringGroom: note?.behaviorDuringGroom ?? '',
    timeTakenMinutes: note?.timeTakenMinutes ?? null,
    beforePhotoIds: note?.beforePhotoIds ?? [],
    afterPhotoIds: note?.afterPhotoIds ?? [],
    notes: note?.notes ?? '',
  });
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const p = pet.name;

  const save = async () => {
    if (note) await updateRecord<GroomNote>('groomNotes', note.id, d);
    else await createRecord<GroomNote>('groomNotes', { ...d, appointmentId, petId: pet.id });
    toast(`Groom note saved for ${p}`);
    onDone();
  };

  return (
    <div className="space-y-4" data-testid={`groom-form-${p}`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={`Coat condition (${p})`} required value={d.coatCondition} onChange={(e) => set('coatCondition', e.target.value as CoatCondition)}>
          {COAT_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {COAT_CONDITION_LABELS[c]}
            </option>
          ))}
        </Select>
        <TextInput label={`Style (${p})`} value={d.style} onChange={(e) => set('style', e.target.value)} placeholder="Teddy bear face, 1/2 inch body" />
        <TextInput label={`Blade or comb (${p})`} value={d.bladeOrComb} onChange={(e) => set('bladeOrComb', e.target.value)} placeholder="#7F or #4 + 1/2 comb" />
        <TextInput
          label={`Time taken, minutes (${p})`}
          type="number"
          min={0}
          value={d.timeTakenMinutes ?? ''}
          onChange={(e) => set('timeTakenMinutes', e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))))}
        />
        <TextInput label={`Behavior during groom (${p})`} wrapClass="sm:col-span-2" value={d.behaviorDuringGroom} onChange={(e) => set('behaviorDuringGroom', e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">Before photos</p>
          <div className="mb-2 flex flex-wrap gap-3">
            {d.beforePhotoIds.map((id) => (
              <PhotoThumb key={id} photoId={id} alt={`${p} before`} onRemove={() => set('beforePhotoIds', d.beforePhotoIds.filter((x) => x !== id))} />
            ))}
          </div>
          <PhotoPicker label="Add before photo" multiple onAdded={(ids) => set('beforePhotoIds', [...d.beforePhotoIds, ...ids])} testId={`before-input-${p}`} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">After photos</p>
          <div className="mb-2 flex flex-wrap gap-3">
            {d.afterPhotoIds.map((id) => (
              <PhotoThumb key={id} photoId={id} alt={`${p} after`} onRemove={() => set('afterPhotoIds', d.afterPhotoIds.filter((x) => x !== id))} />
            ))}
          </div>
          <PhotoPicker label="Add after photo" multiple onAdded={(ids) => set('afterPhotoIds', [...d.afterPhotoIds, ...ids])} testId={`after-input-${p}`} />
        </div>
      </div>
      <TextArea label={`Notes (${p})`} value={d.notes} onChange={(e) => set('notes', e.target.value)} />
      <div className="flex gap-2">
        <Button variant="primary" onClick={save}>
          Save groom note
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
