import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Mail, MessageSquare, Pencil, Phone, Plus, Trash2, UserX } from 'lucide-react';
import { db } from '@/db/db';
import { deleteOwner, restore } from '@/db/repo';
import { buildMailtoLink, buildSmsLink, buildTelLink } from '@/domain/sms';
import { formatAddress, formatCurrency, formatDateTime, formatPhone, fullName } from '@/domain/format';
import { petVaccineSummary } from '@/domain/vaccines';
import { sumCents } from '@/domain/payments';
import { useSettings } from '@/hooks/data';
import {
  AButton,
  Button,
  Card,
  DefinitionList,
  EmptyState,
  LinkButton,
  Modal,
  PageHeader,
  SectionTitle,
  Stat,
} from '@/components/ui';
import { PetAvatar, StatusBadge, VaccineChip } from '@/components/shared';
import { useFeedback } from '@/components/feedback';

export function OwnerDetail() {
  const { ownerId = '' } = useParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { toast } = useFeedback();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const data = useLiveQuery(async () => {
    const owner = await db.owners.get(ownerId);
    if (!owner) return { owner: null } as const;
    const pets = (await db.pets.where('ownerId').equals(ownerId).toArray()).filter((p) => !p.deletedAt);
    const appts = (await db.appointments.where('ownerId').equals(ownerId).toArray())
      .filter((a) => !a.deletedAt)
      .sort((a, b) => b.start.localeCompare(a.start));
    const payments = (await db.payments.where('appointmentId').anyOf(appts.map((a) => a.id)).toArray()).filter((p) => !p.deletedAt);
    const vaccines = (await db.vaccines.where('petId').anyOf(pets.map((p) => p.id)).toArray()).filter((v) => !v.deletedAt);
    return { owner, pets, appts, payments, vaccines };
  }, [ownerId]);

  if (!data) return null;
  if (!data.owner || data.owner.deletedAt)
    return (
      <EmptyState title="Client not found" actions={<LinkButton to="/clients">Back to clients</LinkButton>}>
        This client may have been deleted. Check Recently deleted to restore it.
      </EmptyState>
    );
  const { owner, pets, appts, payments, vaccines } = data;
  const petName = (id: string) => pets.find((p) => p.id === id)?.name ?? 'Pet';
  const today = new Date();

  const doDelete = async (withPets: boolean) => {
    setDeleteOpen(false);
    await deleteOwner(owner.id, withPets);
    toast(`${fullName(owner)} deleted`, 'success', {
      label: 'Undo',
      onClick: async () => {
        await restore('owners', owner.id);
        if (withPets) for (const p of pets) await restore('pets', p.id);
      },
    });
    navigate('/clients');
  };

  return (
    <div>
      <PageHeader
        title={fullName(owner)}
        back="/clients"
        subtitle={owner.preferredContact ? `Prefers ${owner.preferredContact}` : undefined}
        actions={
          <>
            <LinkButton to={`/clients/${owner.id}/edit`}>
              <Pencil size={18} aria-hidden="true" /> Edit
            </LinkButton>
            <Button variant="ghost" onClick={() => setDeleteOpen(true)} aria-label="Delete client">
              <Trash2 size={18} aria-hidden="true" /> Delete
            </Button>
          </>
        }
      />

      {owner.phone && (
        <div className="mb-4 flex flex-wrap gap-2">
          <AButton href={buildTelLink(owner.phone)} variant="secondary">
            <Phone size={18} aria-hidden="true" /> Call
          </AButton>
          <AButton href={buildSmsLink(owner.phone, '')} variant="secondary">
            <MessageSquare size={18} aria-hidden="true" /> Text
          </AButton>
          {owner.email && (
            <AButton href={buildMailtoLink(owner.email)} variant="secondary">
              <Mail size={18} aria-hidden="true" /> Email
            </AButton>
          )}
          <LinkButton to={`/appointments/new?ownerId=${owner.id}`} variant="primary">
            <CalendarPlus size={18} aria-hidden="true" /> Book
          </LinkButton>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Visits" value={appts.filter((a) => a.status === 'completed').length} />
        <Stat label="No-shows" value={owner.noShowCount} testId="no-show-count" tone={owner.noShowCount ? 'red' : undefined} />
        <Stat label="Total paid" value={formatCurrency(sumCents(payments.map((p) => p.total)))} testId="payments-total" />
      </div>

      <Card>
        <DefinitionList
          items={[
            ['Phone', formatPhone(owner.phone)],
            ['Email', owner.email],
            ['Address', formatAddress(owner.address)],
            ['Emergency contact', [owner.emergencyContactName, formatPhone(owner.emergencyContactPhone)].filter(Boolean).join(' · ')],
            ['Notes', owner.notes],
          ]}
        />
      </Card>

      <SectionTitle
        action={
          <LinkButton to={`/pets/new?ownerId=${owner.id}`} variant="primary">
            <Plus size={18} aria-hidden="true" /> Add pet
          </LinkButton>
        }
      >
        Pets
      </SectionTitle>
      {pets.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">No pets yet.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" data-testid="owner-pets">
          {pets.map((p) => {
            const s = petVaccineSummary(vaccines.filter((v) => v.petId === p.id), today, settings.vaccineAlertDays);
            return (
              <li key={p.id}>
                <Link
                  to={`/pets/${p.id}`}
                  data-testid={`pet-card-${p.name}`}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <PetAvatar pet={p} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {p.name}
                      {!p.active && <span className="font-normal text-slate-500"> (inactive)</span>}
                    </span>
                    <span className="block text-sm text-slate-600 dark:text-slate-400">
                      {[p.breed, p.weightLb != null ? `${p.weightLb} lb` : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <VaccineChip status={s.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <SectionTitle>Appointment history</SectionTitle>
      {appts.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-400">No appointments yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800/60">
          {appts.map((a) => {
            const pay = payments.find((p) => p.appointmentId === a.id);
            return (
              <li key={a.id}>
                <Link to={`/appointments/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 min-h-11 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500">
                  <span>
                    <span className="block font-medium">{formatDateTime(a.start)}</span>
                    <span className="block text-sm text-slate-600 dark:text-slate-400">{a.petIds.map(petName).join(', ')}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {pay && <span className="font-medium">{formatCurrency(pay.total)}</span>}
                    <StatusBadge status={a.status} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete ${fullName(owner)}?`}
        footer={
          <>
            <Button onClick={() => setDeleteOpen(false)}>Cancel</Button>
            {pets.length > 0 && <Button onClick={() => doDelete(false)}>Delete client only</Button>}
            <Button variant="danger" onClick={() => doDelete(true)} data-testid="delete-owner-and-pets">
              <UserX size={18} aria-hidden="true" /> {pets.length ? 'Delete client and pets' : 'Delete client'}
            </Button>
          </>
        }
      >
        <p>
          {pets.length
            ? `Do you also want to delete their ${pets.length === 1 ? 'pet' : `${pets.length} pets`} (${pets.map((p) => p.name).join(', ')})?`
            : 'This client has no pets.'}
        </p>
        <p className="mt-2 text-slate-600 dark:text-slate-400">You can restore deleted items from Recently deleted for 30 days.</p>
      </Modal>
    </div>
  );
}
