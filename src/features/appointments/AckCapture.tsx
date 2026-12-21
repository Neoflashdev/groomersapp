import { useState } from 'react';
import { createRecord } from '@/db/repo';
import { ACK_KINDS, type Acknowledgment, type AckKind, type Pet } from '@/db/schema';
import { fillTemplate } from '@/domain/sms';
import { useSettings } from '@/hooks/data';
import { dataUrlToBlob, savePhotoBlob } from '@/lib/photos';
import { Button, Modal, Select, TextArea, TextInput } from '@/components/ui';
import { PhotoPicker, PhotoThumb, SignaturePad } from '@/components/shared';
import { useFeedback } from '@/components/feedback';

const KIND_LABELS: Record<AckKind, string> = { matting: 'Matting', behavior: 'Behavior', health: 'Health', general: 'General' };

export function AckCapture({
  appointmentId,
  pets,
  defaultOwnerName,
  onClose,
}: {
  appointmentId: string;
  pets: Pet[];
  defaultOwnerName: string;
  onClose: () => void;
}) {
  const settings = useSettings();
  const { toast } = useFeedback();
  const [petId, setPetId] = useState(pets[0]?.id ?? '');
  const [kind, setKind] = useState<AckKind>('matting');
  const petName = pets.find((p) => p.id === petId)?.name ?? '';
  const [text, setText] = useState(() => fillTemplate(settings.ackTemplates.matting, { petName: pets[0]?.name }));
  const [textTouched, setTextTouched] = useState(false);
  const [ownerName, setOwnerName] = useState(defaultOwnerName);
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [signature, setSignature] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const refill = (k: AckKind, pName: string) => {
    if (!textTouched) setText(fillTemplate(settings.ackTemplates[k], { petName: pName }));
  };

  const save = async () => {
    const errs: Record<string, string> = {};
    if (!text.trim()) errs.text = 'Text is required';
    if (!ownerName.trim()) errs.ownerName = 'Owner must type their name';
    if (!signature) errs.signature = 'Owner signature is required';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const blob = await dataUrlToBlob(signature!);
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="signature-pad"]');
      const sigId = await savePhotoBlob(blob, canvas?.width ?? 600, canvas?.height ?? 200, 'image/png');
      await createRecord<Acknowledgment>('acknowledgments', {
        appointmentId,
        petId,
        kind,
        text: text.trim(),
        ownerName: ownerName.trim(),
        signaturePngId: sigId,
        photoIds,
        signedAt: new Date().toISOString(),
      });
      toast('Acknowledgment saved');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Get acknowledgment"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            Save acknowledgment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Pet"
            value={petId}
            onChange={(e) => {
              setPetId(e.target.value);
              refill(kind, pets.find((p) => p.id === e.target.value)?.name ?? '');
            }}
          >
            {pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select
            label="Kind"
            value={kind}
            onChange={(e) => {
              const k = e.target.value as AckKind;
              setKind(k);
              refill(k, petName);
            }}
          >
            {ACK_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        </div>
        <TextArea
          label="Text shown to the owner"
          rows={6}
          value={text}
          error={errors.text}
          onChange={(e) => {
            setText(e.target.value);
            setTextTouched(true);
          }}
        />
        <div>
          <p className="mb-2 text-sm font-medium">Photos</p>
          <div className="mb-2 flex flex-wrap gap-3">
            {photoIds.map((id) => (
              <PhotoThumb key={id} photoId={id} alt="Acknowledgment photo" onRemove={() => setPhotoIds(photoIds.filter((x) => x !== id))} />
            ))}
          </div>
          <PhotoPicker label="Add photo" multiple onAdded={(ids) => setPhotoIds([...photoIds, ...ids])} testId="ack-photo-input" />
        </div>
        <TextInput label="Owner name (typed by owner)" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} error={errors.ownerName} />
        <SignaturePad label="Owner signature" onChange={setSignature} />
        {errors.signature && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{errors.signature}</p>}
      </div>
    </Modal>
  );
}
