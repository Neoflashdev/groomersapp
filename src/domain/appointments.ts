import { addMinutes, parseISO } from 'date-fns';
import type { Appointment, AppointmentStatus } from '@/db/schema';

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  booked: 'Booked',
  checked_in: 'Checked in',
  completed: 'Completed',
  no_show: 'No-show',
  cancelled: 'Cancelled',
};

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ['checked_in', 'no_show', 'cancelled'],
  checked_in: ['completed', 'no_show', 'cancelled', 'booked'],
  completed: ['checked_in'], // reopen (with confirmation)
  no_show: ['booked'],
  cancelled: ['booked'],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Change in owner's no-show count caused by a status change. */
export function noShowDelta(from: AppointmentStatus, to: AppointmentStatus): number {
  if (from !== 'no_show' && to === 'no_show') return 1;
  if (from === 'no_show' && to !== 'no_show') return -1;
  return 0;
}

export function appointmentEnd(a: Pick<Appointment, 'start' | 'durationMinutes'>): Date {
  return addMinutes(parseISO(a.start), a.durationMinutes);
}

/** Active (booked/checked-in/completed) appointments that overlap the given time range. */
export function findOverlaps(
  candidate: Pick<Appointment, 'start' | 'durationMinutes'> & { id?: string },
  appointments: Appointment[],
): Appointment[] {
  const s = parseISO(candidate.start);
  const e = addMinutes(s, candidate.durationMinutes);
  return appointments.filter((a) => {
    if (a.deletedAt || a.id === candidate.id) return false;
    if (a.status === 'cancelled' || a.status === 'no_show') return false;
    const as = parseISO(a.start);
    const ae = appointmentEnd(a);
    return as < e && s < ae;
  });
}
