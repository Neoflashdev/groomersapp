import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Users } from 'lucide-react';
import { useOwners, usePets, useVaccines, useSettings } from '@/hooks/data';
import { searchClients } from '@/domain/search';
import { formatPhone, fullName } from '@/domain/format';
import { petVaccineSummary } from '@/domain/vaccines';
import { EmptyState, LinkButton, PageHeader, inputClass } from '@/components/ui';
import { PetAvatar, VaccineChip } from '@/components/shared';
import { LoadDemoButton } from '@/features/backup/LoadDemoButton';

export function ClientsList() {
  const owners = useOwners();
  const pets = usePets();
  const vaccines = useVaccines();
  const settings = useSettings();
  const [q, setQ] = useState('');
  const hits = useMemo(() => searchClients(owners ?? [], pets ?? [], q), [owners, pets, q]);
  const today = new Date();

  if (!owners || !pets) return null;
  return (
    <div>
      <PageHeader
        title="Clients"
        actions={
          <LinkButton to="/clients/new" variant="primary">
            <Plus size={18} aria-hidden="true" /> Add client
          </LinkButton>
        }
      />
      {owners.length === 0 ? (
        <EmptyState
          icon={<Users size={40} aria-hidden="true" />}
          title="No clients yet"
          actions={
            <>
              <LinkButton to="/clients/new" variant="primary">
                Add your first client
              </LinkButton>
              <LoadDemoButton />
            </>
          }
        >
          Add owners and their pets to keep every groom on record.
        </EmptyState>
      ) : (
        <>
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} aria-hidden="true" />
            <label htmlFor="client-search" className="sr-only">
              Search clients
            </label>
            <input
              id="client-search"
              type="search"
              className={`${inputClass} pl-10`}
              placeholder="Search by owner, pet, phone or breed"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <p className="mb-2 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
            {hits.length} {hits.length === 1 ? 'client' : 'clients'}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="client-list">
            {hits.map((h) => (
              <li key={h.owner.id}>
                <Link
                  to={`/clients/${h.owner.id}`}
                  className="flex min-h-11 flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <span className="font-semibold">{fullName(h.owner)}</span>
                    <span className="text-sm text-slate-600 dark:text-slate-400">{formatPhone(h.owner.phone)}</span>
                  </div>
                  {h.pets.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {h.pets.map((p) => {
                        const s = petVaccineSummary((vaccines ?? []).filter((v) => v.petId === p.id), today, settings.vaccineAlertDays);
                        return (
                          <li key={p.id} className="flex items-center gap-2 min-w-0">
                            <PetAvatar pet={p} size={32} />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium">
                                {p.name}
                                {!p.active && <span className="text-slate-500"> (inactive)</span>}
                              </span>
                              <span className="block text-xs text-slate-600 dark:text-slate-400">{p.breed}</span>
                            </span>
                            {s.status !== 'ok' && <VaccineChip status={s.status} />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
