import { Link, useSearchParams } from 'react-router-dom';
import { addDays, addWeeks, eachDayOfInterval, endOfWeek, format, isSameDay, parseISO, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, MapPin, Plus } from 'lucide-react';
import { useAppointments, useOwners, usePets } from '@/hooks/data';
import type { Appointment } from '@/db/schema';
import { formatAddress, formatDate, formatTime, fullName, mapsUrl, toISODate } from '@/domain/format';
import { Button, LinkButton, PageHeader, cx } from '@/components/ui';
import { STATUS_BORDER, StatusBadge } from '@/components/shared';

const DAY_START = 7;
const DAY_END = 19;

export function Calendar() {
  const [sp, setSp] = useSearchParams();
  const view = sp.get('view') === 'week' ? 'week' : 'day';
  const date = sp.get('date') ? parseISO(sp.get('date')!) : new Date();
  const appts = useAppointments();
  const pets = usePets();
  const owners = useOwners();

  const go = (d: Date, v = view) => setSp({ view: v, date: toISODate(d) }, { replace: true });
  const step = (n: number) => go(view === 'day' ? addDays(date, n) : addWeeks(date, n));

  const dayAppts = (d: Date) =>
    (appts ?? []).filter((a) => isSameDay(parseISO(a.start), d)).sort((a, b) => a.start.localeCompare(b.start));

  const title = view === 'day' ? format(date, 'EEEE, MM/dd/yyyy') : `${formatDate(startOfWeek(date))} – ${formatDate(endOfWeek(date))}`;

  const Item = ({ a, compact }: { a: Appointment; compact?: boolean }) => {
    const o = owners?.find((x) => x.id === a.ownerId);
    const names = a.petIds.map((id) => pets?.find((p) => p.id === id)?.name ?? '').join(', ');
    const addr = a.isMobile ? formatAddress(a.address ?? o?.address) : '';
    return (
      <div data-testid="cal-appt" className={cx('rounded-lg border border-l-4 border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-800', STATUS_BORDER[a.status], a.status === 'cancelled' && 'opacity-70')}>
        <Link to={`/appointments/${a.id}`} className="block hover:underline">
          <span className="block font-semibold">
            {formatTime(a.start)} {names}
          </span>
          <span className="block text-sm text-slate-600 dark:text-slate-400">{fullName(o)}</span>
        </Link>
        <div className="mt-1">
          <StatusBadge status={a.status} />
        </div>
        {addr && (
          <div className={cx('mt-1 text-sm', compact && 'break-words')}>
            <span className="flex items-start gap-1 text-slate-700 dark:text-slate-300">
              <MapPin size={14} aria-hidden="true" className="mt-0.5 shrink-0" /> {addr}
            </span>
            <a href={mapsUrl(addr)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-accent-700 underline dark:text-accent-300" data-testid="maps-link">
              Open in Maps
            </a>
          </div>
        )}
      </div>
    );
  };

  if (!appts || !pets || !owners) return null;
  const todaysHours = dayAppts(date).map((a) => parseISO(a.start).getHours());
  const minH = Math.min(DAY_START, ...todaysHours);
  const maxH = Math.max(DAY_END, ...todaysHours);
  const hours = Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i);

  return (
    <div>
      <PageHeader
        title="Calendar"
        actions={
          <LinkButton to={`/appointments/new?date=${toISODate(date)}`} variant="primary">
            <Plus size={18} aria-hidden="true" /> New
          </LinkButton>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" onClick={() => step(-1)} aria-label={view === 'day' ? 'Previous day' : 'Previous week'}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button onClick={() => go(new Date())}>Today</Button>
          <Button variant="ghost" onClick={() => step(1)} aria-label={view === 'day' ? 'Next day' : 'Next week'}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div role="group" aria-label="Calendar view" className="inline-flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-600">
          {(['day', 'week'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => go(date, v)}
              className={cx(
                'min-h-11 rounded-md px-4 font-medium capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
                view === v ? 'bg-accent-600 text-white' : 'text-slate-700 dark:text-slate-200',
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <h2 className="mb-3 text-lg font-semibold" data-testid="cal-title">
        {title}
      </h2>

      {view === 'day' ? (
        <ol className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800/40" data-testid="day-view">
          {hours.map((h) => {
            const list = dayAppts(date).filter((a) => parseISO(a.start).getHours() === h);
            const label = format(new Date(2000, 0, 1, h), 'h a');
            return (
              <li key={h} className="grid grid-cols-[4rem_1fr] gap-2 p-2">
                <span className="pt-2 text-sm text-slate-600 dark:text-slate-400">{label}</span>
                <div className="space-y-2 min-w-0">
                  {list.map((a) => (
                    <Item key={a.id} a={a} />
                  ))}
                  <Link
                    to={`/appointments/new?date=${toISODate(date)}&time=${String(h).padStart(2, '0')}:00`}
                    aria-label={`Add appointment at ${label}`}
                    className="flex min-h-11 items-center rounded-lg border border-dashed border-transparent px-2 text-sm text-slate-500 hover:border-slate-300 hover:text-accent-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 dark:text-slate-400"
                  >
                    <Plus size={16} aria-hidden="true" className="mr-1" /> {list.length ? 'Add another' : 'Open slot'}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-7" data-testid="week-view">
          {eachDayOfInterval({ start: startOfWeek(date), end: endOfWeek(date) }).map((d) => {
            const list = dayAppts(d);
            const isToday = isSameDay(d, new Date());
            return (
              <section key={d.toISOString()} aria-label={format(d, 'EEEE MM/dd')} className={cx('min-w-0 rounded-xl border bg-white p-2 dark:bg-slate-800/40', isToday ? 'border-accent-500' : 'border-slate-200 dark:border-slate-700')}>
                <button type="button" onClick={() => go(d, 'day')} className="mb-2 min-h-11 w-full rounded-lg text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500">
                  {format(d, 'EEE MM/dd')}
                  {isToday && <span className="ml-1 text-sm font-normal text-accent-700 dark:text-accent-300">(today)</span>}
                </button>
                <div className="space-y-2">
                  {list.map((a) => (
                    <Item key={a.id} a={a} compact />
                  ))}
                  <Link
                    to={`/appointments/new?date=${toISODate(d)}`}
                    aria-label={`Add appointment on ${format(d, 'EEEE MM/dd')}`}
                    className="flex min-h-11 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-600 hover:text-accent-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 dark:border-slate-600 dark:text-slate-400"
                  >
                    <Plus size={16} aria-hidden="true" /> Add
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
