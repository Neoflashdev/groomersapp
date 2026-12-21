import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { db } from '@/db/db';
import { createRecord, emptyOwner, updateRecord } from '@/db/repo';
import type { Owner } from '@/db/schema';
import { isValidPhone } from '@/domain/format';
import { Button, Card, PageHeader, Select, TextArea, TextInput } from '@/components/ui';
import { PhoneInput } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { ensurePersistence } from '@/pwa/persistence';

type Draft = ReturnType<typeof emptyOwner>;

const ownerFormSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  phone: z.string().refine(isValidPhone, 'Enter a 10-digit phone number'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
  emergencyContactPhone: z.union([z.literal(''), z.string().refine(isValidPhone, 'Enter a 10-digit phone number')]),
});

export function OwnerForm() {
  const { ownerId } = useParams();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [draft, setDraft] = useState<Draft>(emptyOwner());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(!ownerId);

  useEffect(() => {
    if (!ownerId) return;
    db.owners.get(ownerId).then((o) => {
      if (o) {
        const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = o;
        setDraft(rest);
      }
      setLoaded(true);
    });
  }, [ownerId]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setAddr = (k: keyof Draft['address'], v: string) => setDraft((d) => ({ ...d, address: { ...d.address, [k]: v } }));

  const submit = async (e: FormEvent, addPet = false) => {
    e.preventDefault();
    const r = ownerFormSchema.safeParse(draft);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const i of r.error.issues) errs[String(i.path[0])] = i.message;
      setErrors(errs);
      document.getElementById(`owner-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setErrors({});
    const clean = { ...draft, firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), email: draft.email.trim() };
    if (ownerId) {
      await updateRecord<Owner>('owners', ownerId, clean);
      toast('Client saved');
      navigate(`/clients/${ownerId}`);
    } else {
      const o = await createRecord<Owner>('owners', clean);
      void ensurePersistence();
      toast('Client added');
      navigate(addPet ? `/pets/new?ownerId=${o.id}` : `/clients/${o.id}`, { replace: true });
    }
  };

  if (!loaded) return null;
  return (
    <form onSubmit={(e) => submit(e)} noValidate>
      <PageHeader title={ownerId ? 'Edit client' : 'New client'} back />
      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="owner-firstName" label="First name" required value={draft.firstName} onChange={(e) => set('firstName', e.target.value)} error={errors.firstName} autoComplete="given-name" />
          <TextInput id="owner-lastName" label="Last name" value={draft.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" />
          <PhoneInput id="owner-phone" label="Mobile phone" required value={draft.phone} onChange={(v) => set('phone', v)} error={errors.phone} />
          <TextInput id="owner-email" label="Email" type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} error={errors.email} autoComplete="email" />
          <Select label="Preferred contact" value={draft.preferredContact} onChange={(e) => set('preferredContact', e.target.value as Draft['preferredContact'])}>
            <option value="text">Text</option>
            <option value="call">Call</option>
            <option value="email">Email</option>
          </Select>
        </div>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">Address</legend>
          <TextInput label="Street" wrapClass="sm:col-span-2" value={draft.address.street} onChange={(e) => setAddr('street', e.target.value)} autoComplete="street-address" />
          <TextInput label="City" value={draft.address.city} onChange={(e) => setAddr('city', e.target.value)} autoComplete="address-level2" />
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="State" value={draft.address.state} onChange={(e) => setAddr('state', e.target.value.toUpperCase().slice(0, 2))} autoComplete="address-level1" />
            <TextInput label="ZIP" inputMode="numeric" value={draft.address.zip} onChange={(e) => setAddr('zip', e.target.value.replace(/[^\d-]/g, '').slice(0, 10))} autoComplete="postal-code" />
          </div>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">Emergency contact</legend>
          <TextInput label="Name" value={draft.emergencyContactName} onChange={(e) => set('emergencyContactName', e.target.value)} />
          <PhoneInput id="owner-emergencyContactPhone" label="Phone" value={draft.emergencyContactPhone} onChange={(v) => set('emergencyContactPhone', v)} error={errors.emergencyContactPhone} />
        </fieldset>
        <TextArea label="Notes" value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
      </Card>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" variant="primary">
          Save client
        </Button>
        {!ownerId && (
          <Button type="button" onClick={(e) => submit(e as unknown as FormEvent, true)}>
            Save and add pet
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
