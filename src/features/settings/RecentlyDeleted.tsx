import { useLiveQuery } from 'dexie-react-hooks';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { RotateCcw, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import { hardDelete, restore } from '@/db/repo';
import type { SoftDeleteTable } from '@/db/schema';
import { formatCurrency, formatDate, formatDateTime, fullName } from '@/domain/format';
import { Button, Card, EmptyState, PageHeader } from '@/components/ui';
import { useFeedback } from '@/components/feedback';

const KIND: Record<SoftDeleteTable, string> = {
  owners: 'Client',
  pets: 'Pet',
  vaccines: 'Vaccine',
  services: 'Service',
  appointments: 'Appointment',
  payments: 'Payment',
};

export function RecentlyDeleted() {
  const { confirm, toast } = useFeedback();
  const items = useLiveQuery(async () => {
    const owners = await db.owners.toArray();
    const pets = await db.pets.toArray();
    const out: Array<{ table: SoftDeleteTable; id: string; label: string; deletedAt: string }> = [];
    for (const o of owners) if (o.deletedAt) out.push({ table: 'owners', id: o.id, label: fullName(o), deletedAt: o.deletedAt });
    for (const p of pets) if (p.deletedAt) out.push({ table: 'pets', id: p.id, label: `${p.name} (${fullName(owners.find((o) => o.id === p.ownerId))})`, deletedAt: p.deletedAt });
    for (const v of await db.vaccines.toArray())
      if (v.deletedAt) out.push({ table: 'vaccines', id: v.id, label: `${v.type} for ${pets.find((p) => p.id === v.petId)?.name ?? 'pet'}, expires ${formatDate(v.expiresOn)}`, deletedAt: v.deletedAt });
    for (const s of await db.services.toArray()) if (s.deletedAt) out.push({ table: 'services', id: s.id, label: s.name, deletedAt: s.deletedAt });
    for (const a of await db.appointments.toArray())
      if (a.deletedAt) out.push({ table: 'appointments', id: a.id, label: `${formatDateTime(a.start)} · ${a.petIds.map((id) => pets.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}`, deletedAt: a.deletedAt });
    for (const p of await db.payments.toArray()) if (p.deletedAt) out.push({ table: 'payments', id: p.id, label: `${formatCurrency(p.total)} on ${formatDate(p.paidAt)}`, deletedAt: p.deletedAt });
    return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }, []);
  if (!items) return null;
  const now = new Date();
  return (
    <div>
      <PageHeader title="Recently deleted" subtitle="Items are kept for 30 days, then removed for good." />
      {items.length === 0 ? (
        <EmptyState title="Nothing deleted" />
      ) : (
        <ul className="space-y-2" data-testid="deleted-list">
          {items.map((it) => (
            <li key={`${it.table}:${it.id}`}>
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    <span className="text-slate-600 dark:text-slate-400">{KIND[it.table]}:</span> {it.label}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Deleted {formatDate(it.deletedAt)} · {Math.max(0, 30 - differenceInCalendarDays(now, parseISO(it.deletedAt)))} days left
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await restore(it.table, it.id);
                      toast(`${KIND[it.table]} restored`);
                    }}
                  >
                    <RotateCcw size={16} aria-hidden="true" /> Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (await confirm({ title: 'Delete permanently?', message: `${it.label} will be gone for good. This cannot be undone.`, confirmLabel: 'Delete permanently', danger: true })) {
                        await hardDelete(it.table, it.id);
                        toast('Deleted permanently');
                      }
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" /> Delete forever
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
