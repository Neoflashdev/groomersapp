import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Copy, FileSignature, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import { restore, softDelete, updateRecord } from '@/db/repo';
import type { Pet, Vaccine } from '@/db/schema';
import { formatDate, formatPhone, fullName, toISODate } from '@/domain/format';
import { petVaccineSummary, vaccineRecordStatus, VACCINE_LABELS } from '@/domain/vaccines';
import { lastCompletedGroom, nextDueDate } from '@/domain/rebook';
import { COAT_CONDITION_LABELS, SIZE_BAND_LABELS, sizeBandFor } from '@/domain/pricing';
import { useSettings } from '@/hooks/data';
import {
  Badge,
  Button,
  Card,
  DefinitionList,
  EmptyState,
  LinkButton,
  PageHeader,
  SectionTitle,
} from '@/components/ui';
import { PetAvatar, PhotoThumb, RecordStatusChip, VaccineChip } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { FLAG_LABELS } from './PetForm';
import { VaccineEditor } from './VaccineEditor';
import { printAcknowledgment } from '@/features/appointments/ackPdf';

export function PetProfile() {
  const { petId = '' } = useParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { toast } = useFeedback();
  const [vaxEdit, setVaxEdit] = useState<Vaccine | 'new' | null>(null);

  const data = useLiveQuery(async () => {
    const pet = await db.pets.get(petId);
    if (!pet) return { pet: null } as const;
    const owner = await db.owners.get(pet.ownerId);
    const vaccines = (await db.vaccines.where('petId').equals(petId).toArray()).filter((v) => !v.deletedAt);
    const appts = (await db.appointments.where('petIds').equals(petId).toArray()).filter((a) => !a.deletedAt);
    const notes = (await db.groomNotes.where('petId').equals(petId).toArray()).filter((n) => !n.deletedAt);
    const acks = (await db.acknowledgments.where('petId').equals(petId).toArray()).filter((n) => !n.deletedAt);
    return { pet, owner, vaccines, appts, notes, acks };
  }, [petId]);

  if (!data) return null;
  if (!data.pet || data.pet.deletedAt)
    return (
      <EmptyState title="Pet not found" actions={<LinkButton to="/clients">Back to clients</LinkButton>}>
        This pet may have been deleted. Check Recently deleted to restore it.
      </EmptyState>
    );
  const { pet, owner, vaccines, appts, notes, acks } = data;
  const today = new Date();
  const summary = petVaccineSummary(vaccines, today, settings.vaccineAlertDays);
  const last = lastCompletedGroom(pet.id, appts);
  const nextDue = last ? nextDueDate(last, pet.rebookIntervalWeeks) : null;
  const completed = appts
    .filter((a) => a.status === 'completed')
    .sort((a, b) => b.start.localeCompare(a.start));
  const lastAppt = completed[0];
  const bookDate = nextDue && nextDue > today ? nextDue : today;

  const timeline = completed.map((a) => ({ appt: a, note: notes.find((n) => n.appointmentId === a.id) }));
  const sortedVax = [...vaccines].sort((a, b) => a.type.localeCompare(b.type) || b.expiresOn.localeCompare(a.expiresOn));

  const doDelete = async () => {
    await softDelete('pets', pet.id);
    toast(`${pet.name} deleted`, 'success', { label: 'Undo', onClick: () => restore('pets', pet.id) });
    navigate(owner ? `/clients/${owner.id}` : '/clients');
  };

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <PetAvatar pet={pet} size={56} />
            <span>{pet.name}</span>
          </span>
        }
        back={owner ? `/clients/${owner.id}` : '/clients'}
        subtitle={
          owner && (
            <Link to={`/clients/${owner.id}`} className="underline underline-offset-2 hover:text-accent-700">
              {fullName(owner)}
            </Link>
          )
        }
        actions={
          <>
            <LinkButton to={`/pets/${pet.id}/edit`}>
              <Pencil size={18} aria-hidden="true" /> Edit
            </LinkButton>
            <Button variant="ghost" onClick={doDelete}>
              <Trash2 size={18} aria-hidden="true" /> Delete
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" data-testid="pet-chips">
        <VaccineChip status={summary.status} />
        {!pet.active && <Badge>Inactive</Badge>}
        {pet.behaviorFlags.map((f) => (
          <Badge key={f} tone={f === 'good' ? 'green' : f === 'bites' || f === 'muzzle' ? 'red' : 'amber'}>
            {FLAG_LABELS[f]}
          </Badge>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <LinkButton
          variant="primary"
          to={`/appointments/new?ownerId=${pet.ownerId}&petIds=${pet.id}&date=${toISODate(bookDate)}`}
        >
          <CalendarPlus size={18} aria-hidden="true" /> Book again
        </LinkButton>
        {lastAppt && (
          <LinkButton to={`/appointments/new?ownerId=${pet.ownerId}&petIds=${pet.id}&date=${toISODate(bookDate)}&copyFrom=${lastAppt.id}`}>
            <Copy size={18} aria-hidden="true" /> Copy last groom
          </LinkButton>
        )}
        {!pet.active && (
          <Button onClick={() => updateRecord<Pet>('pets', pet.id, { active: true })}>Mark active</Button>
        )}
      </div>

      <Card>
        <DefinitionList
          items={[
            ['Breed', [pet.breed, pet.species === 'cat' ? 'Cat' : 'Dog'].filter(Boolean).join(' · ')],
            ['Sex', `${pet.sex === 'unknown' ? 'Unknown' : pet.sex === 'male' ? 'Male' : 'Female'}${pet.spayedNeutered ? ' (spayed/neutered)' : ''}`],
            ['Age', pet.birthDate ? `Born ${formatDate(pet.birthDate)}` : pet.ageYears != null ? `${pet.ageYears} years` : ''],
            ['Weight', pet.weightLb != null ? `${pet.weightLb} lb (${SIZE_BAND_LABELS[sizeBandFor(pet.weightLb, settings.sizeBands)]})` : ''],
            ['Coat type', settings.coatTypes.find((c) => c.id === pet.coatTypeId)?.name ?? ''],
            ['Color', pet.color],
            ['Microchip', pet.microchip],
            ['Rebook every', `${pet.rebookIntervalWeeks} weeks`],
            ['Last groom', last ? formatDate(last) : 'Never'],
            ['Next due', nextDue ? formatDate(nextDue) : ''],
            ['Vet', [pet.vetName, formatPhone(pet.vetPhone)].filter(Boolean).join(' · ')],
            ['Allergies', pet.allergies],
            ['Medications', pet.medications],
            ['Health notes', pet.healthNotes],
            ['Behavior notes', pet.behaviorNotes],
          ]}
        />
      </Card>

      <SectionTitle
        action={
          <Button variant="primary" onClick={() => setVaxEdit('new')}>
            <Plus size={18} aria-hidden="true" /> Add vaccine
          </Button>
        }
      >
        Vaccines
      </SectionTitle>
      {summary.rabies === 'missing' && (
        <p className="mb-2"><VaccineChip status="missing_rabies" label="No rabies record on file" /></p>
      )}
      {sortedVax.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">No vaccine records.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" data-testid="vaccine-list">
          {sortedVax.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setVaxEdit(v)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 dark:border-slate-700 dark:bg-slate-800/60"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {VACCINE_LABELS[v.type]}
                    {v.type === 'other' && v.notes ? `: ${v.notes}` : ''}
                  </span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">
                    Expires {formatDate(v.expiresOn)}
                    {v.certificatePhotoId ? ' · certificate attached' : ''}
                  </span>
                </span>
                <RecordStatusChip status={vaccineRecordStatus(v, today, settings.vaccineAlertDays)} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>Groom history</SectionTitle>
      {timeline.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">No completed grooms yet.</p>
      ) : (
        <ol className="relative space-y-3 border-l-2 border-accent-200 pl-4 dark:border-accent-800" data-testid="groom-history">
          {timeline.map(({ appt, note }) => (
            <li key={appt.id} className="relative">
              <span className="absolute -left-[1.4rem] top-2 h-3 w-3 rounded-full bg-accent-600" aria-hidden="true" />
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link to={`/appointments/${appt.id}`} className="font-semibold underline-offset-2 hover:underline">
                    {formatDate(appt.start)}
                  </Link>
                  {note && <span className="text-sm text-slate-600 dark:text-slate-400">{COAT_CONDITION_LABELS[note.coatCondition]}</span>}
                </div>
                {note ? (
                  <>
                    <DefinitionList
                      items={[
                        ['Style', note.style],
                        ['Blade / comb', note.bladeOrComb],
                        ['Behavior', note.behaviorDuringGroom],
                        ['Time taken', note.timeTakenMinutes ? `${note.timeTakenMinutes} min` : ''],
                        ['Notes', note.notes],
                      ]}
                    />
                    {(note.beforePhotoIds.length > 0 || note.afterPhotoIds.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-4">
                        {note.beforePhotoIds.length > 0 && (
                          <div>
                            <p className="text-sm text-slate-600 dark:text-slate-400">Before</p>
                            <div className="flex gap-2">
                              {note.beforePhotoIds.map((id) => (
                                <PhotoThumb key={id} photoId={id} alt={`${pet.name} before`} />
                              ))}
                            </div>
                          </div>
                        )}
                        {note.afterPhotoIds.length > 0 && (
                          <div>
                            <p className="text-sm text-slate-600 dark:text-slate-400">After</p>
                            <div className="flex gap-2">
                              {note.afterPhotoIds.map((id) => (
                                <PhotoThumb key={id} photoId={id} alt={`${pet.name} after`} />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-slate-600 dark:text-slate-400">No groom note.</p>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}

      <SectionTitle>Acknowledgments</SectionTitle>
      {acks.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">None.</p>
      ) : (
        <ul className="space-y-2">
          {acks.map((a) => (
            <li key={a.id}>
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <FileSignature size={18} aria-hidden="true" className="mr-1 inline" />
                  <span className="font-medium capitalize">{a.kind}</span> signed by {a.ownerName} on {formatDate(a.signedAt)}
                </span>
                <Button size="sm" onClick={() => printAcknowledgment(a.id)}>
                  <Printer size={16} aria-hidden="true" /> PDF
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {vaxEdit && <VaccineEditor petId={pet.id} vaccine={vaxEdit === 'new' ? null : vaxEdit} onClose={() => setVaxEdit(null)} />}
    </div>
  );
}
