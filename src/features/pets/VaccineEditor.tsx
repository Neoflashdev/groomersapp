import { useState } from 'react';
import { addYears, parseISO } from 'date-fns';
import { createRecord, softDelete, updateRecord } from '@/db/repo';
import { VACCINE_TYPES, type Vaccine } from '@/db/schema';
import { toISODate } from '@/domain/format';
import { Button, Modal, Select, TextInput } from '@/components/ui';
import { PhotoPicker, PhotoThumb } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { VACCINE_LABELS } from '@/domain/vaccines';

export function VaccineEditor({ petId, vaccine, onClose }: { petId: string; vaccine: Vaccine | null; onClose: () => void }) {
  const { toast } = useFeedback();
  const [type, setType] = useState<Vaccine['type']>(vaccine?.type ?? 'rabies');
  const [dateGiven, setDateGiven] = useState(vaccine?.dateGiven ?? '');
  const [expiresOn, setExpiresOn] = useState(vaccine?.expiresOn ?? '');
  const [notes, setNotes] = useState(vaccine?.notes ?? '');
  const [photoId, setPhotoId] = useState<string | null>(vaccine?.certificatePhotoId ?? null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) {
      setError('Enter the expiration date');
      document.getElementById('vax-expires')?.focus();
      return;
    }
    const data = { petId, type, dateGiven: dateGiven || null, expiresOn, notes, certificatePhotoId: photoId };
    if (vaccine) await updateRecord<Vaccine>('vaccines', vaccine.id, data);
    else await createRecord<Vaccine>('vaccines', data);
    toast('Vaccine saved');
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={vaccine ? 'Edit vaccine' : 'Add vaccine'}
      footer={
        <>
          {vaccine && (
            <Button
              variant="ghost"
              className="mr-auto"
              onClick={async () => {
                await softDelete('vaccines', vaccine.id);
                toast('Vaccine deleted');
                onClose();
              }}
            >
              Delete
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Save vaccine
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select label="Vaccine" value={type} onChange={(e) => setType(e.target.value as Vaccine['type'])}>
          {VACCINE_TYPES.map((t) => (
            <option key={t} value={t}>
              {VACCINE_LABELS[t]}
            </option>
          ))}
        </Select>
        <TextInput
          label="Date given"
          type="date"
          value={dateGiven}
          onChange={(e) => {
            setDateGiven(e.target.value);
            if (!expiresOn && e.target.value) setExpiresOn(toISODate(addYears(parseISO(e.target.value), 1)));
          }}
        />
        <TextInput id="vax-expires" label="Expires on" type="date" required value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} error={error} />
        <TextInput label={type === 'other' ? 'Vaccine name / notes' : 'Notes'} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div>
          <p className="mb-2 text-sm font-medium">Certificate photo</p>
          <div className="flex flex-wrap items-center gap-3">
            {photoId && <PhotoThumb photoId={photoId} alt="Vaccine certificate" onRemove={() => setPhotoId(null)} />}
            <PhotoPicker label={photoId ? 'Replace certificate' : 'Attach certificate'} onAdded={(ids) => setPhotoId(ids[0])} testId="vax-cert-input" />
          </div>
        </div>
      </div>
    </Modal>
  );
}
