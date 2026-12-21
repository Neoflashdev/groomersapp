import { canTransition, findOverlaps, noShowDelta, appointmentEnd } from '@/domain/appointments';
import { makeAppt } from './helpers';

describe('appointments', () => {
  it('status transitions', () => {
    expect(canTransition('booked', 'checked_in')).toBe(true);
    expect(canTransition('checked_in', 'completed')).toBe(true);
    expect(canTransition('booked', 'completed')).toBe(false);
    expect(canTransition('booked', 'no_show')).toBe(true);
    expect(canTransition('checked_in', 'cancelled')).toBe(true);
    expect(canTransition('completed', 'checked_in')).toBe(true);
    expect(canTransition('no_show', 'booked')).toBe(true);
  });
  it('no-show delta', () => {
    expect(noShowDelta('booked', 'no_show')).toBe(1);
    expect(noShowDelta('no_show', 'booked')).toBe(-1);
    expect(noShowDelta('booked', 'checked_in')).toBe(0);
    expect(noShowDelta('no_show', 'no_show')).toBe(0);
  });
  it('overlaps ignore cancelled/no-show/self/deleted', () => {
    const list = [
      makeAppt({ id: 'x', status: 'booked', start: '2026-06-15T10:00:00', durationMinutes: 60 }),
      makeAppt({ id: 'c', status: 'cancelled', start: '2026-06-15T10:00:00' }),
      makeAppt({ id: 'd', status: 'booked', start: '2026-06-15T10:00:00', deletedAt: '2026-01-01T00:00:00Z' }),
      makeAppt({ id: 'n', status: 'no_show', start: '2026-06-15T10:00:00' }),
    ];
    expect(findOverlaps({ start: '2026-06-15T10:30:00', durationMinutes: 30 }, list).map((a) => a.id)).toEqual(['x']);
    expect(findOverlaps({ start: '2026-06-15T11:00:00', durationMinutes: 30 }, list)).toEqual([]);
    expect(findOverlaps({ id: 'x', start: '2026-06-15T10:00:00', durationMinutes: 30 }, list)).toEqual([]);
    expect(appointmentEnd(list[0]).getHours()).toBe(11);
  });
});
