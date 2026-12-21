import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, differenceInCalendarDays, endOfWeek, format, parseISO, startOfDay, startOfWeek } from 'date-fns';
import { CalendarPlus, ClipboardCheck, DatabaseBackup, MapPin, PawPrint, ShieldAlert } from 'lucide-react';
import { useAppointments, useNow, useOwners, usePets, useSettings, useVaccines } from '@/hooks/data';
import { getRebookList } from '@/domain/rebook';
import { petVaccineSummary } from '@/domain/vaccines';
import { formatAddress, formatDuration, formatTime, fullName } from '@/domain/format';
import { setAppointmentStatus } from '@/db/repo';
import { getStorageInfo, requestPersistence } from '@/lib/storage';
import { Banner, Button, EmptyState, LinkButton, PageHeader, SectionTitle, Stat, cx } from '@/components/ui';
import { STATUS_BORDER, StatusBadge } from '@/components/shared';
import { useFeedback } from '@/components/feedback';
import { LoadDemoButton } from '@/features/backup/LoadDemoButton';
import { IosInstallHint } from '@/pwa/pwa';

export function Today() {
  const now = useNow();
  const owners = useOwners();
  const pets = usePets();
  const appts = useAppointments();
  const vaccines = useVaccines();
  const settings = useSettings();
  const { toast } = useFeedback();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [storageWarn, setStorageWarn] = useState(false);

  useEffect(() => {
    getStorageInfo().then((i) => {
      setPersisted(i.persisted);
      setStorageWarn(i.supported && i.percent > 80);
    });
  }, []);

  const todayStart = startOfDay(now);
  const todays = useMemo(
    () =>
      (appts ?? [])
        .filter((a) => differenceInCalendarDays(parseISO(a.start), todayStart) === 0)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [appts, todayStart],
  );
  const rebookCount = useMemo(() => getRebookList(pets ?? [], appts ?? [], now).length, [pets, appts, now]);
  const vaxCount = useMemo(
    () =>
      (pets ?? []).filter((p) => {
        if (!p.active) return false;
        const s = petVaccineSummary((vaccines ?? []).filter((v) => v.petId === p.id), now, settings.vaccineAlertDays);
        return s.status !== 'ok';
      }).length,
    [pets, vaccines, now, settings.vaccineAlertDays],
  );
  const weekCount = useMemo(() => {
    const s = startOfWeek(now);
    const e = endOfWeek(now);
    return (appts ?? []).filter((a) => {
      const d = parseISO(a.start);
      return d >= s && d <= e && a.status !== 'cancelled';
    }).length;
  }, [appts, now]);

  if (!owners || !pets || !appts) return null;
  const petName = (id: string) => pets.find((p) => p.id === id)?.name ?? '';
  const ownerOf = (id: string) => owners.find((o) => o.id === id);
  const backupStale = !settings.lastBackupAt || differenceInCalendarDays(now, parseISO(settings.lastBackupAt)) > 7;

  return (
    <div>
      <PageHeader
        title="Today"
        subtitle={format(now, 'EEEE, MM/dd/yyyy')}
        actions={
          owners.length > 0 ? (
            <LinkButton to="/appointments/new" variant="primary">
              <CalendarPlus size={18} aria-hidden="true" /> New appointment
            </LinkButton>
          ) : undefined
        }
      />
      <div className="space-y-2 mb-4">
        <IosInstallHint />
        {owners.length > 0 && backupStale && (
          <Banner
            tone="amber"
            icon={<DatabaseBackup />}
            testId="backup-banner"
            action={<LinkButton to="/backup" variant="primary">Back up now</LinkButton>}
          >
            {settings.lastBackupAt ? 'Your last backup was more than 7 days ago.' : 'You have never backed up your data.'} Your data lives only on this device.
          </Banner>
        )}
        {persisted === false && (
          <Banner
            tone="blue"
            icon={<ShieldAlert />}
            testId="persist-banner"
            action={
              <Button
                onClick={async () => {
                  const r = await requestPersistence();
                  setPersisted(!!r);
                  toast(r ? 'Storage is now protected' : 'The browser did not allow protected storage. Installing the app usually helps.', r ? 'success' : 'info');
                }}
              >
                Protect my data
              </Button>
            }
          >
            The browser may clear app data when space runs low. Ask it to keep your data.
          </Banner>
        )}
        {storageWarn && (
          <Banner tone="red" testId="storage-warning">
            Storage is over 80% full. Export a backup and remove old photos.
          </Banner>
        )}
      </div>

      {owners.length === 0 ? (
        <EmptyState
          icon={<PawPrint size={40} aria-hidden="true" />}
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
          Start by adding a client and their pets, or load demo data to look around.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Due to rebook" value={rebookCount} to="/rebook" testId="count-rebook" tone={rebookCount ? 'amber' : undefined} />
            <Stat label="Vaccine alerts" value={vaxCount} to="/vaccines" testId="count-vaccines" tone={vaxCount ? 'red' : undefined} />
            <Stat label="This week" value={weekCount} to="/calendar?view=week" testId="count-week" />
          </div>

          <SectionTitle>Today's appointments</SectionTitle>
          {todays.length === 0 ? (
            <EmptyState title="Nothing booked today" actions={<LinkButton to="/appointments/new">Book an appointment</LinkButton>} />
          ) : (
            <ul className="space-y-2" data-testid="today-list">
              {todays.map((a) => {
                const o = ownerOf(a.ownerId);
                const addr = a.isMobile ? formatAddress(a.address ?? o?.address) : '';
                return (
                  <li key={a.id} className={cx('rounded-xl border border-l-4 border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/60', STATUS_BORDER[a.status])}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link to={`/appointments/${a.id}`} className="min-w-0 hover:underline">
                        <span className="block text-lg font-semibold">
                          {formatTime(a.start)} · {a.petIds.map(petName).join(', ')}
                        </span>
                        <span className="block text-slate-600 dark:text-slate-400">
                          {fullName(o)} · {formatDuration(a.durationMinutes)}
                        </span>
                        {addr && (
                          <span className="flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400">
                            <MapPin size={14} aria-hidden="true" /> {addr}
                          </span>
                        )}
                      </Link>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {a.status === 'booked' && (
                        <Button size="sm" variant="primary" onClick={() => setAppointmentStatus(a.id, 'checked_in')}>
                          <ClipboardCheck size={16} aria-hidden="true" /> Check in
                        </Button>
                      )}
                      {a.status === 'checked_in' && (
                        <LinkButton to={`/appointments/${a.id}`} variant="success" className="min-h-11 px-3 text-sm">
                          Groom notes & checkout
                        </LinkButton>
                      )}
                      {(a.status === 'booked' || a.status === 'checked_in') && (
                        <Button size="sm" onClick={() => setAppointmentStatus(a.id, 'no_show')}>
                          No-show
                        </Button>
                      )}
                      <LinkButton to={`/appointments/${a.id}`} className="min-h-11 px-3 text-sm">
                        Open
                      </LinkButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            Tomorrow: {(appts ?? []).filter((a) => differenceInCalendarDays(parseISO(a.start), addDays(todayStart, 1)) === 0 && a.status !== 'cancelled').length} appointments.{' '}
            <Link to="/calendar" className="underline">Open calendar</Link>
          </p>
        </>
      )}
    </div>
  );
}
