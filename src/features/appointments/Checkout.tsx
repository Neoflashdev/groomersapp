import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import { nowIso, setAppointmentStatus, uuid } from '@/db/repo';
import { PAYMENT_METHODS, type Appointment, type Payment, type PaymentLine, type PaymentMethod, type Pet, type Service, type Settings } from '@/db/schema';
import { computeTotals, tipFromPercent, TIP_PRESETS } from '@/domain/payments';
import { formatCurrency } from '@/domain/format';
import { Button, Card, Select, TextInput, cx, inputClass } from '@/components/ui';
import { MoneyInput } from '@/components/shared';
import { estimateForPet } from './estimate';

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  venmo: 'Venmo',
  zelle: 'Zelle',
  check: 'Check',
  other: 'Other',
};

export function prefillLines(appt: Appointment, pets: Pet[], services: Service[], settings: Settings): PaymentLine[] {
  const lines: PaymentLine[] = [];
  for (const pp of appt.plannedPets) {
    const pet = pets.find((p) => p.id === pp.petId);
    const b = estimateForPet(pp, pet, services, settings);
    const petName = pet?.name ?? '';
    if (pp.baseServiceId) lines.push({ serviceName: b.baseName, petName, amount: b.base + b.coatAdj + b.rounding });
    if (b.matting) lines.push({ serviceName: 'Matting surcharge', petName, amount: b.matting });
    b.addons.forEach((a) => lines.push({ serviceName: a.name, petName, amount: a.amount }));
    if (!pp.baseServiceId && b.rounding) lines.push({ serviceName: 'Rounding', petName, amount: b.rounding });
  }
  return lines;
}

export function Checkout({
  appointment,
  pets,
  services,
  settings,
  existing,
  missingNotes,
  onCompleted,
}: {
  appointment: Appointment;
  pets: Pet[];
  services: Service[];
  settings: Settings;
  existing: Payment | undefined;
  missingNotes: string[];
  onCompleted: () => void;
}) {
  const [lines, setLines] = useState<PaymentLine[]>(() => existing?.lines ?? prefillLines(appointment, pets, services, settings));
  const [discount, setDiscount] = useState(existing?.discount ?? 0);
  const [tipPct, setTipPct] = useState<number | 'custom' | null>(existing ? 'custom' : null);
  const [customTip, setCustomTip] = useState(existing?.tip ?? 0);
  const [method, setMethod] = useState<PaymentMethod>(existing?.method ?? 'cash');
  const [note, setNote] = useState(existing?.note ?? '');
  const [saving, setSaving] = useState(false);

  const pre = computeTotals(lines, discount, 0);
  const tip = tipPct === 'custom' || tipPct === null ? (tipPct === null ? 0 : customTip) : tipFromPercent(pre.afterDiscount, tipPct);
  const totals = useMemo(() => computeTotals(lines, discount, tip), [lines, discount, tip]);

  const updateLine = (i: number, ch: Partial<PaymentLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...ch } : l)));

  const complete = async () => {
    setSaving(true);
    try {
      const t = nowIso();
      const payment: Payment = {
        id: existing?.id ?? uuid(),
        createdAt: existing?.createdAt ?? t,
        updatedAt: t,
        deletedAt: null,
        appointmentId: appointment.id,
        lines: lines.filter((l) => l.serviceName.trim() || l.amount),
        discount: totals.discount,
        tip: totals.tip,
        total: totals.total,
        method,
        paidAt: existing?.paidAt ?? t,
        note,
      };
      await db.payments.put(payment);
      await setAppointmentStatus(appointment.id, 'completed');
      onCompleted();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-4" as="section">
      <h2 className="text-lg font-semibold">Checkout</h2>
      <div className="space-y-3" role="group" aria-label="Line items">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2" data-testid="checkout-line">
            <div className="min-w-0">
              <label className="text-sm font-medium" htmlFor={`line-name-${i}`}>
                Item {i + 1}
              </label>
              <input
                id={`line-name-${i}`}
                className={inputClass}
                value={l.petName ? `${l.serviceName}` : l.serviceName}
                onChange={(e) => updateLine(i, { serviceName: e.target.value })}
              />
              {l.petName && <span className="text-xs text-slate-600 dark:text-slate-400">for {l.petName}</span>}
            </div>
            <MoneyInput label="Amount" cents={l.amount} onChange={(c) => updateLine(i, { amount: c })} id={`line-amount-${i}`} />
            <Button variant="ghost" aria-label={`Remove item ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))} className={cx(l.petName && 'mb-5')}>
              <Trash2 size={18} aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button size="sm" onClick={() => setLines([...lines, { serviceName: '', petName: '', amount: 0 }])}>
          <Plus size={16} aria-hidden="true" /> Add item
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput label="Discount" cents={discount} onChange={setDiscount} id="checkout-discount" />
        <Select label="Payment method" id="checkout-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {METHOD_LABELS[m]}
            </option>
          ))}
        </Select>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Tip</legend>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={tipPct === null ? 'primary' : 'secondary'} aria-pressed={tipPct === null} onClick={() => setTipPct(null)}>
            No tip
          </Button>
          {TIP_PRESETS.map((p) => (
            <Button key={p} size="sm" variant={tipPct === p ? 'primary' : 'secondary'} aria-pressed={tipPct === p} onClick={() => setTipPct(p)}>
              {p}%
            </Button>
          ))}
          <Button size="sm" variant={tipPct === 'custom' ? 'primary' : 'secondary'} aria-pressed={tipPct === 'custom'} onClick={() => { setCustomTip(tip); setTipPct('custom'); }}>
            Custom
          </Button>
        </div>
        {tipPct === 'custom' && <MoneyInput label="Custom tip" cents={customTip} onChange={setCustomTip} id="checkout-tip" wrapClass="mt-2 max-w-xs" />}
      </fieldset>

      <TextInput label="Payment note" value={note} onChange={(e) => setNote(e.target.value)} />

      <dl className="space-y-1 rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
        <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatCurrency(totals.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">−{formatCurrency(totals.discount)}</dd></div>
        <div className="flex justify-between"><dt>Tip</dt><dd className="tabular-nums" data-testid="checkout-tip">{formatCurrency(totals.tip)}</dd></div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold dark:border-slate-700">
          <dt>Total</dt>
          <dd className="tabular-nums" data-testid="checkout-total">{formatCurrency(totals.total)}</dd>
        </div>
      </dl>

      {missingNotes.length > 0 && (
        <p role="alert" className="text-amber-800 dark:text-amber-300">
          Add a groom note for {missingNotes.join(', ')} before completing.
        </p>
      )}
      <Button variant="success" block disabled={saving || missingNotes.length > 0} onClick={complete}>
        Complete & save payment
      </Button>
    </Card>
  );
}
