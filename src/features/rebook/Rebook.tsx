import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { addDays, startOfDay } from 'date-fns';
import { CalendarPlus, ClipboardList, Clock, MessageSquare, Phone, EyeOff } from 'lucide-react';
import { useAppointments, useNow, useOwners, usePets, useSettings } from '@/hooks/data';
import { getRebookList } from '@/domain/rebook';
import { buildSmsLink, buildTelLink, fillTemplate } from '@/domain/sms';
import { formatDate, fullName, toISODate } from '@/domain/format';
import { updateRecord } from '@/db/repo';
import type { Pet } from '@/db/schema';
import { AButton, Badge, Button, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { PetAvatar } from '@/components/shared';
import { useFeedback } from '@/components/feedback';

export function Rebook() {
  const now = useNow();
  const pets = usePets();
  const appts = useAppointments();
  const owners = useOwners();
  const settings = useSettings();
  const { toast } = useFeedback();
  const items = useMemo(() => getRebookList(pets ?? [], appts ?? [], now), [pets, appts, now]);
  if (!pets || !appts || !owners) return null;

  return (
    <div>
      <PageHeader title="Rebook" subtitle="Pets due in the next 7 days or overdue, with nothing booked." />
      {items.length === 0 ? (
        <EmptyState icon={<ClipboardList size={40} aria-hidden="true" />} title="Everyone is booked">
          Pets show up here when their next groom is due within a week and they have no upcoming appointment.
        </EmptyState>
      ) : (
        <ul className="space-y-2" data-testid="rebook-list">
          {items.map((it) => {
            const o = owners.find((x) => x.id === it.pet.ownerId);
            const body = fillTemplate(settings.reminderTemplates.rebook, {
              ownerFirstName: o?.firstName,
              petName: it.pet.name,
              petNames: it.pet.name,
              businessName: settings.businessName,
              groomerName: settings.groomerName,
              weeksSince: it.weeksSince,
              phone: settings.phone,
            });
            const overdue = it.daysOverdue > 0;
            return (
              <li key={it.pet.id} data-testid={`rebook-row-${it.pet.name}`} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link to={`/pets/${it.pet.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                    <PetAvatar pet={it.pet} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{it.pet.name}</span>
                      <span className="block text-sm text-slate-600 dark:text-slate-400">
                        {fullName(o)} · last groom {formatDate(it.lastGroom)}
                      </span>
                    </span>
                  </Link>
                  {overdue ? (
                    <Badge tone="red" icon={<Clock size={14} aria-hidden="true" />}>
                      {it.weeksOverdue >= 1 ? `${it.weeksOverdue} wk overdue` : `${it.daysOverdue} days overdue`}
                    </Badge>
                  ) : (
                    <Badge tone="amber" icon={<Clock size={14} aria-hidden="true" />}>
                      {it.daysOverdue === 0 ? 'Due today' : `Due in ${-it.daysOverdue} days`}
                    </Badge>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {o?.phone && (
                    <>
                      <AButton href={buildSmsLink(o.phone, body)} variant="primary" data-testid="text-reminder" className="min-h-11 px-3 text-sm">
                        <MessageSquare size={16} aria-hidden="true" /> Text reminder
                      </AButton>
                      <AButton href={buildTelLink(o.phone)} className="min-h-11 px-3 text-sm">
                        <Phone size={16} aria-hidden="true" /> Call
                      </AButton>
                    </>
                  )}
                  <LinkButton
                    to={`/appointments/new?ownerId=${it.pet.ownerId}&petIds=${it.pet.id}&date=${toISODate(it.nextDue > now ? it.nextDue : now)}`}
                    className="min-h-11 px-3 text-sm"
                  >
                    <CalendarPlus size={16} aria-hidden="true" /> Book
                  </LinkButton>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await updateRecord<Pet>('pets', it.pet.id, { snoozedUntil: toISODate(addDays(startOfDay(new Date()), 7)) });
                      toast(`${it.pet.name} snoozed for 1 week`, 'success', {
                        label: 'Undo',
                        onClick: () => updateRecord<Pet>('pets', it.pet.id, { snoozedUntil: null }),
                      });
                    }}
                  >
                    <Clock size={16} aria-hidden="true" /> Snooze 1 week
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await updateRecord<Pet>('pets', it.pet.id, { active: false });
                      toast(`${it.pet.name} marked inactive`, 'success', {
                        label: 'Undo',
                        onClick: () => updateRecord<Pet>('pets', it.pet.id, { active: true }),
                      });
                    }}
                  >
                    <EyeOff size={16} aria-hidden="true" /> Mark inactive
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
