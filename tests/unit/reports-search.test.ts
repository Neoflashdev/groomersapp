import { paymentsToCsv, summarizeReport } from '@/domain/reports';
import { searchClients } from '@/domain/search';
import type { Owner, Payment } from '@/db/schema';
import { makeAppt, makePet } from './helpers';

const T = '2026-01-01T00:00:00.000Z';
const pay = (over: Partial<Payment>): Payment => ({ id: 'p', createdAt: T, updatedAt: T, deletedAt: null, appointmentId: 'a', lines: [], discount: 0, tip: 0, total: 0, method: 'cash', paidAt: '2026-06-10T12:00:00', note: '', ...over });

describe('reports', () => {
  it('summarizes a range', () => {
    const ps = [
      pay({ id: '1', lines: [{ serviceName: 'Full', petName: 'A', amount: 8000 }], tip: 1600, total: 9600, method: 'cash' }),
      pay({ id: '2', lines: [{ serviceName: 'Full', petName: 'B', amount: 6000 }, { serviceName: 'Nails', petName: 'B', amount: 1500 }], discount: 500, tip: 0, total: 7000, method: 'card' }),
      pay({ id: '3', total: 99999, paidAt: '2026-01-01T12:00:00' }),
      pay({ id: '4', total: 99999, deletedAt: T }),
    ];
    const appts = [makeAppt({ start: '2026-06-10T10:00:00' }), makeAppt({ id: 'b', status: 'no_show', start: '2026-06-11T10:00:00' })];
    const r = summarizeReport(ps, appts, new Date(2026, 5, 1), new Date(2026, 5, 30, 23, 59));
    expect(r.collected).toBe(16600);
    expect(r.tips).toBe(1600);
    expect(r.revenue).toBe(15000);
    expect(r.payments).toBe(2);
    expect(r.averageTicket).toBe(8300);
    expect(r.grooms).toBe(1);
    expect(r.noShows).toBe(1);
    expect(r.byMethod[0]).toEqual({ method: 'cash', total: 9600, count: 1 });
    expect(r.topServices[0]).toEqual({ name: 'Full', count: 2, total: 14000 });
    expect(summarizeReport([], [], new Date(), new Date()).averageTicket).toBe(0);
  });
  it('csv escapes', () => {
    const csv = paymentsToCsv([{ paidAt: '', date: '06/10/2026', owner: 'Lee, Ann', pets: 'Bo "B"', services: 'Full', subtotal: 1000, discount: 0, tip: 200, total: 1200, method: 'cash', note: '' }]);
    expect(csv.split('\r\n')[1]).toBe('06/10/2026,"Lee, Ann","Bo ""B""",Full,10.00,0.00,2.00,12.00,cash,');
  });
});

describe('search', () => {
  const o = (id: string, first: string, last: string, phone: string): Owner => ({ id, createdAt: T, updatedAt: T, deletedAt: null, firstName: first, lastName: last, phone, email: `${first}@x.com`, address: { street: '', city: '', state: '', zip: '' }, emergencyContactName: '', emergencyContactPhone: '', preferredContact: 'text', notes: '', noShowCount: 0 });
  const owners = [o('1', 'Ann', 'Lee', '5551234567'), o('2', 'Bob', 'Ray', '5559876543'), { ...o('3', 'Del', 'Eted', '5550000000'), deletedAt: T }];
  const pets = [makePet({ id: 'p1', ownerId: '1', name: 'Biscuit', breed: 'Shih Tzu' }), makePet({ id: 'p2', ownerId: '2', name: 'Rex', breed: 'Husky' })];
  it('by owner, pet, phone, breed', () => {
    expect(searchClients(owners, pets, 'ann').map((h) => h.owner.id)).toEqual(['1']);
    expect(searchClients(owners, pets, 'rex').map((h) => h.owner.id)).toEqual(['2']);
    expect(searchClients(owners, pets, '987').map((h) => h.owner.id)).toEqual(['2']);
    expect(searchClients(owners, pets, '(555) 123').map((h) => h.owner.id)).toEqual(['1']);
    expect(searchClients(owners, pets, 'shih').map((h) => h.matchedPetIds)).toEqual([['p1']]);
    expect(searchClients(owners, pets, '').length).toBe(2);
    expect(searchClients(owners, pets, 'zzz')).toEqual([]);
  });
});
