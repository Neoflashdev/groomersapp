import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addWeeks, parseISO } from 'date-fns';
import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  MapPin,
  MessageSquare,
  Pencil,
  Printer,
  RotateCcw,
  Trash2,
  UserX,
} from 'lucide-react';
import { db } from '@/db/db';
import { nowIso, restore, setAppointmentStatus, softDelete, updateRecord } from '@/db/repo';
import type { Appointment, AppointmentStatus } from '@/db/schema';
import {
  formatAddress,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
  formatTime,
  fullName,
  mapsUrl,
  toISODate,
} from '@/domain/format';
import { buildSmsLink, fillTemplate, joinNames } from '@/domain/sms';
import { COAT_CONDITION_LABELS } from '@/domain/pricing';
import { useSettings } from '@/hooks/data';
import { AButton, Banner, Button, Card, DefinitionList, EmptyState, LinkButton, PageHeader, SectionTitle } from '@/components/ui';
import { PetAvatar, PhotoThumb, StatusBadge } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { receiptPdf, savePdf } from '@/lib/pdf';
import { GroomNoteForm } from './GroomNoteForm';
import { AckCapture } from './AckCapture';
import { Checkout, METHOD_LABELS } from './Checkout';
import { printAcknowledgment } from './ackPdf';

export function AppointmentDetail() {
  const { appointmentId = '' } = useParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { toast, confirm } = useFeedback();
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [ackOpen, setAckOpen] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);

  const data = useLiveQuery(async () => {
    const appt = await db.appointments.get(appointmentId);
    if (!appt) return { appt: null } as const;
    const owner = await db.owners.get(appt.ownerId);
    const pets = (await db.pets.bulkGet(appt.petIds)).filter((p): p is NonNullable<typeof p> => !!p);
    const notes = (await db.groomNotes.where('appointmentId').equals(appointmentId).toArray()).filter((n) => !n.deletedAt);
    const acks = (await db.acknowledgments.where('appointmentId').equals(appointmentId).toArray()).filter((n) => !n.deletedAt);
    const payment = (await db.payments.where('appointmentId').equals(appointmentId).toArray()).find((p) => !p.deletedAt);
    const services = (await db.services.toArray()).filter((s) => !s.deletedAt);
    return { appt, owner, pets, notes, acks, payment, services };
  }, [appointmentId]);

  if (!data) return null;
  if (!data.appt || data.appt.deletedAt)
    return (
      <EmptyState title="Appointment not found" actions={<LinkButton to="/calendar">Go to calendar</LinkButton>}>
        It may have been deleted.
      </EmptyState>
    );
  const { appt, owner, pets, notes, acks, payment, services } = data;
  const petNames = joinNames(pets.map((p) => p.name));
  const missingNotes = pets.filter((p) => !notes.some((n) => n.petId === p.id)).map((p) => p.name);
  const interval = pets.length ? Math.min(...pets.map((p) => p.rebookIntervalWeeks)) : settings.defaultRebookWeeks;
  const nextDate = addWeeks(parseISO(appt.start), interval);
  const addr = appt.isMobile ? formatAddress(appt.address ?? owner?.address) : '';

  const reminderLink = owner?.phone
    ? buildSmsLink(
        owner.phone,
        fillTemplate(settings.reminderTemplates.appointment, {
          ownerFirstName: owner.firstName,
          petNames,
          petName: pets[0]?.name,
          businessName: settings.businessName,
          groomerName: settings.groomerName,
          date: formatDate(appt.start),
          time: formatTime(appt.start),
          phone: settings.phone,
        }),
      )
    : null;

  const changeStatus = async (status: AppointmentStatus, msg: string) => {
    await setAppointmentStatus(appt.id, status);
    toast(msg);
  };

  const bookNextUrl = `/appointments/new?ownerId=${appt.ownerId}&petIds=${appt.petIds.join(',')}&date=${toISODate(nextDate)}&time=${encodeURIComponent(formatTime24(appt.start))}&copyFrom=${appt.id}`;

  return (
    <div>
      <PageHeader
        title={`${formatDate(appt.start)} · ${formatTime(appt.start)}`}
        back
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {owner && (
              <Link to={`/clients/${owner.id}`} className="underline underline-offset-2">
                {fullName(owner)}
              </Link>
            )}
            <span>· {formatDuration(appt.durationMinutes)}</span>
            <StatusBadge status={appt.status} />
          </span>
        }
        actions={
          appt.status !== 'completed' ? (
            <LinkButton to={`/appointments/${appt.id}/edit`}>
              <Pencil size={18} aria-hidden="true" /> Edit
            </LinkButton>
          ) : undefined
        }
      />

      {(justCompleted || appt.status === 'completed') && (
        <Banner
          tone="green"
          icon={<CheckCircle2 />}
          testId="book-next-banner"
          action={
            <LinkButton to={bookNextUrl} variant="primary" data-testid="book-next">
              <CalendarPlus size={18} aria-hidden="true" /> Book next
            </LinkButton>
          }
        >
          <strong>Groom complete.</strong> Book the next visit for{' '}
          <span data-testid="book-next-date">{formatDate(nextDate)}</span> ({interval} weeks)?
        </Banner>
      )}

      <div className="my-4 flex flex-wrap gap-2">
        {appt.status === 'booked' && (
          <Button variant="primary" onClick={() => changeStatus('checked_in', 'Checked in')}>
            <ClipboardCheck size={18} aria-hidden="true" /> Check in
          </Button>
        )}
        {reminderLink && (appt.status === 'booked' || appt.status === 'checked_in') && (
          <AButton
            href={reminderLink}
            data-testid="send-reminder"
            onClick={() => updateRecord<Appointment>('appointments', appt.id, { reminderSentAt: nowIso() })}
          >
            <MessageSquare size={18} aria-hidden="true" /> Send reminder
          </AButton>
        )}
        {(appt.status === 'booked' || appt.status === 'checked_in') && (
          <>
            <Button onClick={() => changeStatus('no_show', 'Marked as no-show')}>
              <UserX size={18} aria-hidden="true" /> Mark as no-show
            </Button>
            <Button
              onClick={async () => {
                if (await confirm({ title: 'Cancel appointment?', message: 'The appointment will be marked as cancelled.', confirmLabel: 'Cancel appointment', cancelLabel: 'Keep', danger: true }))
                  await changeStatus('cancelled', 'Appointment cancelled');
              }}
            >
              <Ban size={18} aria-hidden="true" /> Cancel
            </Button>
          </>
        )}
        {(appt.status === 'no_show' || appt.status === 'cancelled') && (
          <Button onClick={() => changeStatus('booked', 'Back to booked')}>
            <RotateCcw size={18} aria-hidden="true" /> Revert to booked
          </Button>
        )}
        {appt.status === 'completed' && (
          <Button
            onClick={async () => {
              if (await confirm({ title: 'Reopen this appointment?', message: 'It goes back to checked in so you can change notes or payment.', confirmLabel: 'Reopen' })) {
                setJustCompleted(false);
                await changeStatus('checked_in', 'Appointment reopened');
              }
            }}
          >
            <RotateCcw size={18} aria-hidden="true" /> Reopen
          </Button>
        )}
        {(appt.status === 'checked_in' || appt.status === 'completed') && pets.length > 0 && (
          <Button onClick={() => setAckOpen(true)}>
            <FileSignature size={18} aria-hidden="true" /> Get acknowledgment
          </Button>
        )}
        {payment && appt.status === 'completed' && (
          <Button
            onClick={async () => {
              const f = await savePdf(receiptPdf({ payment, appointment: appt, owner, pets, settings }));
              toast(`Saved ${f}`);
            }}
          >
            <Printer size={18} aria-hidden="true" /> Receipt PDF
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={async () => {
            await softDelete('appointments', appt.id);
            toast('Appointment deleted', 'success', { label: 'Undo', onClick: () => restore('appointments', appt.id) });
            navigate(-1);
          }}
        >
          <Trash2 size={18} aria-hidden="true" /> Delete
        </Button>
      </div>

      {appt.isMobile && addr && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <MapPin aria-hidden="true" /> {addr}
          </span>
          <AButton href={mapsUrl(addr)} target="_blank" rel="noopener noreferrer">
            Open in Maps
          </AButton>
        </Card>
      )}
      {appt.notes && (
        <Card className="mb-4">
          <p className="whitespace-pre-line">{appt.notes}</p>
        </Card>
      )}

      <SectionTitle>Pets & groom notes</SectionTitle>
      <div className="space-y-3">
        {pets.map((pet) => {
          const note = notes.find((n) => n.petId === pet.id);
          const pp = appt.plannedPets.find((x) => x.petId === pet.id);
          const planned = pp ? [pp.baseServiceId, ...pp.addonIds].map((id) => services.find((s) => s.id === id)?.name).filter(Boolean) : [];
          const editable = appt.status === 'checked_in' || appt.status === 'booked';
          return (
            <Card key={pet.id} as="section">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <Link to={`/pets/${pet.id}`} className="flex items-center gap-3 font-semibold">
                  <PetAvatar pet={pet} size={40} />
                  {pet.name}
                </Link>
                {planned.length > 0 && <span className="text-sm text-slate-600 dark:text-slate-400">{planned.join(', ')}</span>}
              </div>
              {(pet.behaviorNotes || pet.allergies || pet.healthNotes) && (
                <p className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                  {[pet.behaviorNotes, pet.allergies && `Allergies: ${pet.allergies}`, pet.healthNotes].filter(Boolean).join(' · ')}
                </p>
              )}
              {editingNote === pet.id ? (
                <GroomNoteForm appointmentId={appt.id} pet={pet} note={note} defaultCondition={pp?.coatCondition ?? 'good'} onDone={() => setEditingNote(null)} />
              ) : note ? (
                <div>
                  <DefinitionList
                    items={[
                      ['Coat condition', COAT_CONDITION_LABELS[note.coatCondition]],
                      ['Style', note.style],
                      ['Blade / comb', note.bladeOrComb],
                      ['Behavior', note.behaviorDuringGroom],
                      ['Time taken', note.timeTakenMinutes ? `${note.timeTakenMinutes} min` : ''],
                      ['Notes', note.notes],
                    ]}
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[...note.beforePhotoIds.map((id) => ({ id, l: 'before' })), ...note.afterPhotoIds.map((id) => ({ id, l: 'after' }))].map((x) => (
                      <PhotoThumb key={x.id} photoId={x.id} alt={`${pet.name} ${x.l}`} size={64} />
                    ))}
                  </div>
                  {appt.status !== 'completed' && (
                    <Button size="sm" className="mt-2" onClick={() => setEditingNote(pet.id)}>
                      <Pencil size={16} aria-hidden="true" /> Edit groom note
                    </Button>
                  )}
                </div>
              ) : editable ? (
                <Button variant={appt.status === 'checked_in' ? 'primary' : 'secondary'} onClick={() => setEditingNote(pet.id)}>
                  Add groom note for {pet.name}
                </Button>
              ) : (
                <p className="text-slate-600 dark:text-slate-400">No groom note.</p>
              )}
            </Card>
          );
        })}
      </div>

      {acks.length > 0 && (
        <>
          <SectionTitle>Acknowledgments</SectionTitle>
          <ul className="space-y-2" data-testid="ack-list">
            {acks.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-medium capitalize">{a.kind}</span> · {pets.find((p) => p.id === a.petId)?.name} · signed by {a.ownerName} {formatDateTime(a.signedAt)}
                  </span>
                  <span className="flex items-center gap-2">
                    <PhotoThumb photoId={a.signaturePngId} alt={`Signature of ${a.ownerName}`} size={56} />
                    <Button size="sm" onClick={() => printAcknowledgment(a.id)}>
                      <Printer size={16} aria-hidden="true" /> PDF
                    </Button>
                  </span>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      {appt.status === 'checked_in' && (
        <div className="mt-6">
          <Checkout
            key={payment?.id ?? 'new'}
            appointment={appt}
            pets={pets}
            services={services}
            settings={settings}
            existing={payment}
            missingNotes={missingNotes}
            onCompleted={() => {
              setJustCompleted(true);
              toast('Groom completed and payment saved');
              window.scrollTo(0, 0);
            }}
          />
        </div>
      )}

      {payment && appt.status === 'completed' && (
        <>
          <SectionTitle>Payment</SectionTitle>
          <Card>
            <ul className="space-y-1">
              {payment.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {l.serviceName}
                    {l.petName && <span className="text-slate-600 dark:text-slate-400"> · {l.petName}</span>}
                  </span>
                  <span className="tabular-nums">{formatCurrency(l.amount)}</span>
                </li>
              ))}
              {payment.discount > 0 && (
                <li className="flex justify-between"><span>Discount</span><span className="tabular-nums">−{formatCurrency(payment.discount)}</span></li>
              )}
              <li className="flex justify-between"><span>Tip</span><span className="tabular-nums">{formatCurrency(payment.tip)}</span></li>
              <li className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold dark:border-slate-700">
                <span>Total ({METHOD_LABELS[payment.method]})</span>
                <span className="tabular-nums" data-testid="paid-total">{formatCurrency(payment.total)}</span>
              </li>
            </ul>
          </Card>
        </>
      )}

      {ackOpen && <AckCapture appointmentId={appt.id} pets={pets} defaultOwnerName={fullName(owner)} onClose={() => setAckOpen(false)} />}
    </div>
  );
}

function formatTime24(iso: string): string {
  const d = parseISO(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
