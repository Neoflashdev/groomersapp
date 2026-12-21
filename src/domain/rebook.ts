import { addDays, addWeeks, differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';
import type { Appointment, Pet } from '@/db/schema';

export const REBOOK_WINDOW_DAYS = 7;

/** Date of the most recent completed appointment that included this pet. */
export function lastCompletedGroom(petId: string, appointments: Appointment[]): Date | null {
  let latest: Date | null = null;
  for (const a of appointments) {
    if (a.deletedAt || a.status !== 'completed' || !a.petIds.includes(petId)) continue;
    const d = parseISO(a.start);
    if (!latest || d > latest) latest = d;
  }
  return latest;
}

/** Next booked/checked-in appointment for the pet from the start of today onwards. */
export function nextUpcomingAppointment(
  petId: string,
  appointments: Appointment[],
  now: Date,
): Appointment | null {
  const from = startOfDay(now);
  let best: Appointment | null = null;
  for (const a of appointments) {
    if (a.deletedAt || !a.petIds.includes(petId)) continue;
    if (a.status !== 'booked' && a.status !== 'checked_in') continue;
    const d = parseISO(a.start);
    if (d < from) continue;
    if (!best || d < parseISO(best.start)) best = a;
  }
  return best;
}

export function nextDueDate(lastGroom: Date, intervalWeeks: number): Date {
  return addWeeks(startOfDay(lastGroom), intervalWeeks);
}

export interface RebookItem {
  pet: Pet;
  lastGroom: Date;
  nextDue: Date;
  /** Positive = overdue by N days, negative = due in N days. */
  daysOverdue: number;
  weeksOverdue: number;
  weeksSince: number;
}

export interface RebookEvaluation {
  eligible: boolean;
  reason:
    | 'due'
    | 'inactive'
    | 'deleted'
    | 'no_completed_groom'
    | 'not_due'
    | 'has_future_appointment'
    | 'snoozed';
  item?: RebookItem;
}

export function evaluateRebook(
  pet: Pet,
  appointments: Appointment[],
  now: Date,
): RebookEvaluation {
  const today = startOfDay(now);
  if (pet.deletedAt) return { eligible: false, reason: 'deleted' };
  if (!pet.active) return { eligible: false, reason: 'inactive' };
  const last = lastCompletedGroom(pet.id, appointments);
  if (!last) return { eligible: false, reason: 'no_completed_groom' };
  const nextDue = nextDueDate(last, pet.rebookIntervalWeeks);
  const daysOverdue = differenceInCalendarDays(today, nextDue);
  const item: RebookItem = {
    pet,
    lastGroom: last,
    nextDue,
    daysOverdue,
    weeksOverdue: Math.floor(daysOverdue / 7),
    weeksSince: Math.floor(differenceInCalendarDays(today, startOfDay(last)) / 7),
  };
  if (nextDue > addDays(today, REBOOK_WINDOW_DAYS)) return { eligible: false, reason: 'not_due', item };
  if (nextUpcomingAppointment(pet.id, appointments, now))
    return { eligible: false, reason: 'has_future_appointment', item };
  if (pet.snoozedUntil && parseISO(pet.snoozedUntil) > today)
    return { eligible: false, reason: 'snoozed', item };
  return { eligible: true, reason: 'due', item };
}

/** Pets due (within 7 days) or overdue for rebooking, most overdue first. */
export function getRebookList(pets: Pet[], appointments: Appointment[], now: Date): RebookItem[] {
  return pets
    .map((p) => evaluateRebook(p, appointments, now))
    .filter((e): e is RebookEvaluation & { item: RebookItem } => e.eligible && !!e.item)
    .map((e) => e.item)
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.pet.name.localeCompare(b.pet.name));
}
