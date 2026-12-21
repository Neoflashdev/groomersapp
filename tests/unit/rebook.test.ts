import { evaluateRebook, getRebookList, lastCompletedGroom, nextUpcomingAppointment } from '@/domain/rebook';
import { makeAppt, makePet } from './helpers';

const now = new Date(2026, 5, 15, 9, 0); // Jun 15 2026
const daysAgo = (n: number) => { const d = new Date(2026, 5, 15 - n, 10, 0); return d.toISOString(); };

describe('rebook', () => {
  it('overdue pet appears with correct numbers', () => {
    const pet = makePet({ rebookIntervalWeeks: 6 });
    const appts = [makeAppt({ start: daysAgo(50) })]; // due at 42 days -> 8 days overdue
    const e = evaluateRebook(pet, appts, now);
    expect(e.eligible).toBe(true);
    expect(e.item!.daysOverdue).toBe(8);
    expect(e.item!.weeksOverdue).toBe(1);
    expect(e.item!.weeksSince).toBe(7);
  });
  it('due within next 7 days appears', () => {
    const e = evaluateRebook(makePet(), [makeAppt({ start: daysAgo(36) })], now); // due in 6 days
    expect(e.eligible).toBe(true);
    expect(e.item!.daysOverdue).toBe(-6);
  });
  it('exactly 7 days ahead is included, 8 is not', () => {
    expect(evaluateRebook(makePet(), [makeAppt({ start: daysAgo(35) })], now).eligible).toBe(true);
    const e = evaluateRebook(makePet(), [makeAppt({ start: daysAgo(34) })], now);
    expect(e.eligible).toBe(false);
    expect(e.reason).toBe('not_due');
  });
  it('excluded when it has a future appointment', () => {
    const appts = [makeAppt({ start: daysAgo(60) }), makeAppt({ id: 'a2', status: 'booked', start: new Date(2026, 5, 20, 10).toISOString() })];
    expect(evaluateRebook(makePet(), appts, now).reason).toBe('has_future_appointment');
  });
  it('booked appointment earlier today still counts as upcoming', () => {
    const appts = [makeAppt({ start: daysAgo(60) }), makeAppt({ id: 'a2', status: 'booked', start: new Date(2026, 5, 15, 7).toISOString() })];
    expect(evaluateRebook(makePet(), appts, now).reason).toBe('has_future_appointment');
  });
  it('cancelled future appointment does not block', () => {
    const appts = [makeAppt({ start: daysAgo(60) }), makeAppt({ id: 'a2', status: 'cancelled', start: new Date(2026, 5, 20, 10).toISOString() })];
    expect(evaluateRebook(makePet(), appts, now).eligible).toBe(true);
  });
  it('snoozed until later is hidden; snooze in the past is ignored', () => {
    const appts = [makeAppt({ start: daysAgo(60) })];
    expect(evaluateRebook(makePet({ snoozedUntil: '2026-06-22' }), appts, now).reason).toBe('snoozed');
    expect(evaluateRebook(makePet({ snoozedUntil: '2026-06-15' }), appts, now).eligible).toBe(true);
    expect(evaluateRebook(makePet({ snoozedUntil: '2026-06-01' }), appts, now).eligible).toBe(true);
  });
  it('inactive and deleted pets are excluded', () => {
    const appts = [makeAppt({ start: daysAgo(60) })];
    expect(evaluateRebook(makePet({ active: false }), appts, now).reason).toBe('inactive');
    expect(evaluateRebook(makePet({ deletedAt: '2026-06-01T00:00:00Z' }), appts, now).reason).toBe('deleted');
  });
  it('pets with no completed groom do not appear', () => {
    const appts = [makeAppt({ start: daysAgo(60), status: 'no_show' }), makeAppt({ id: 'x', start: daysAgo(70), status: 'completed', deletedAt: '2026-01-01T00:00:00Z' })];
    expect(evaluateRebook(makePet(), appts, now).reason).toBe('no_completed_groom');
    expect(evaluateRebook(makePet(), [], now).reason).toBe('no_completed_groom');
  });
  it('uses the most recent completed groom', () => {
    const appts = [makeAppt({ id: 'a', start: daysAgo(100) }), makeAppt({ id: 'b', start: daysAgo(10) }), makeAppt({ id: 'c', start: daysAgo(50), petIds: ['other'] })];
    expect(lastCompletedGroom('pet1', appts)!.toISOString()).toBe(daysAgo(10));
    expect(evaluateRebook(makePet(), appts, now).eligible).toBe(false);
  });
  it('list sorted by most overdue and filters ineligible', () => {
    const p1 = makePet({ id: 'p1', name: 'A' });
    const p2 = makePet({ id: 'p2', name: 'B' });
    const p3 = makePet({ id: 'p3', name: 'C' });
    const appts = [
      makeAppt({ id: '1', petIds: ['p1'], start: daysAgo(45) }),
      makeAppt({ id: '2', petIds: ['p2'], start: daysAgo(90) }),
      makeAppt({ id: '3', petIds: ['p3'], start: daysAgo(5) }),
    ];
    expect(getRebookList([p1, p2, p3], appts, now).map((i) => i.pet.id)).toEqual(['p2', 'p1']);
  });
  it('nextUpcomingAppointment picks the earliest', () => {
    const appts = [
      makeAppt({ id: 'late', status: 'booked', start: new Date(2026, 6, 1).toISOString() }),
      makeAppt({ id: 'soon', status: 'checked_in', start: new Date(2026, 5, 16).toISOString() }),
      makeAppt({ id: 'past', status: 'booked', start: new Date(2026, 5, 1).toISOString() }),
    ];
    expect(nextUpcomingAppointment('pet1', appts, now)!.id).toBe('soon');
  });
});
