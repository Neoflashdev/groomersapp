import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, ShieldCheck } from 'lucide-react';
import { useNow, useOwners, usePets, useSettings, useVaccines } from '@/hooks/data';
import { petVaccineSummary, VACCINE_LABELS, type PetVaccineStatus } from '@/domain/vaccines';
import { buildSmsLink, fillTemplate } from '@/domain/sms';
import { formatDate, fullName } from '@/domain/format';
import { AButton, EmptyState, PageHeader, SectionTitle } from '@/components/ui';
import { PetAvatar, RecordStatusChip, VaccineChip } from '@/components/shared';

const ORDER: PetVaccineStatus[] = ['expired', 'missing_rabies', 'expiring'];
const TITLES: Record<string, string> = { expired: 'Expired', missing_rabies: 'Missing rabies', expiring: 'Expiring soon' };

export function Vaccines() {
  const now = useNow();
  const pets = usePets();
  const owners = useOwners();
  const vaccines = useVaccines();
  const settings = useSettings();
  const rows = useMemo(
    () =>
      (pets ?? [])
        .filter((p) => p.active)
        .map((p) => ({ pet: p, s: petVaccineSummary((vaccines ?? []).filter((v) => v.petId === p.id), now, settings.vaccineAlertDays) }))
        .filter((r) => r.s.status !== 'ok'),
    [pets, vaccines, now, settings.vaccineAlertDays],
  );
  if (!pets || !owners || !vaccines) return null;

  return (
    <div>
      <PageHeader title="Vaccines" subtitle={`Expired, missing rabies, or expiring within ${settings.vaccineAlertDays} days.`} />
      {rows.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={40} aria-hidden="true" />} title="All vaccines are up to date" />
      ) : (
        ORDER.map((status) => {
          const group = rows.filter((r) => r.s.status === status);
          if (!group.length) return null;
          return (
            <section key={status} data-testid={`vax-group-${status}`}>
              <SectionTitle>
                {TITLES[status]} ({group.length})
              </SectionTitle>
              <ul className="space-y-2">
                {group.map(({ pet, s }) => {
                  const o = owners.find((x) => x.id === pet.ownerId);
                  const body = fillTemplate(settings.reminderTemplates.vaccine, {
                    ownerFirstName: o?.firstName,
                    petName: pet.name,
                    petNames: pet.name,
                    businessName: settings.businessName,
                    groomerName: settings.groomerName,
                    phone: settings.phone,
                  });
                  return (
                    <li key={pet.id} data-testid={`vax-row-${pet.name}`} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/60">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link to={`/pets/${pet.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                          <PetAvatar pet={pet} />
                          <span>
                            <span className="block font-semibold">{pet.name}</span>
                            <span className="block text-sm text-slate-600 dark:text-slate-400">{fullName(o)}</span>
                          </span>
                        </Link>
                        <VaccineChip status={s.status} />
                      </div>
                      <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                        {s.rabies === 'missing' && <li><VaccineChip status="missing_rabies" label="Rabies: none on file" /></li>}
                        {s.problems.map((p) => (
                          <li key={p.vaccine.id} className="flex items-center gap-1">
                            {VACCINE_LABELS[p.vaccine.type]}
                            {p.vaccine.type === 'other' && p.vaccine.notes ? ` (${p.vaccine.notes})` : ''}: {formatDate(p.vaccine.expiresOn)}
                            <RecordStatusChip status={p.status} />
                          </li>
                        ))}
                      </ul>
                      {o?.phone && (
                        <AButton href={buildSmsLink(o.phone, body)} className="mt-3 min-h-11 px-3 text-sm" data-testid="vax-text">
                          <MessageSquare size={16} aria-hidden="true" /> Ask for certificate
                        </AButton>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
