import type { PriceBreakdown as Breakdown } from '@/domain/pricing';
import { SIZE_BAND_LABELS } from '@/domain/pricing';
import { formatCurrency } from '@/domain/format';
import { cx } from '@/components/ui';

export function PriceBreakdownView({ b, title, testId }: { b: Breakdown; title?: string; testId?: string }) {
  const row = (key: string, label: string, value: string, opts: { strong?: boolean; muted?: boolean; testId?: string } = {}) => (
    <div key={key} data-testid={opts.testId} className={cx('flex justify-between gap-3 py-1', opts.strong && 'font-bold text-lg', opts.muted && 'text-slate-600 dark:text-slate-400')}>
      <dt className="min-w-0">{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  );
  return (
    <div data-testid={testId} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
      {title && <p className="mb-1 font-semibold">{title}</p>}
      <dl className="divide-y divide-slate-200 dark:divide-slate-700">
        {row('base', `${b.baseName} (${SIZE_BAND_LABELS[b.sizeBand]})`, formatCurrency(b.base))}
        {row('coat', `Coat: ${b.coatTypeName} (${b.coatPercent >= 0 ? '+' : ''}${b.coatPercent}%)`, formatCurrency(b.coatAdj))}
        {row('matting', `Matting: ${b.mattingLabel}`, formatCurrency(b.matting))}
        {b.addons.map((a, i) => row(`addon-${i}`, `Add-on: ${a.name}`, formatCurrency(a.amount)))}
        {b.rounding !== 0 && row('rounding', 'Rounding', `${b.rounding > 0 ? '+' : '−'}${formatCurrency(Math.abs(b.rounding))}`, { muted: true })}
        {row('total', 'Total', formatCurrency(b.total), { strong: true, testId: testId ? `${testId}-total` : undefined })}
      </dl>
    </div>
  );
}
