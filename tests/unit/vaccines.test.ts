import { daysUntilExpiry, hasRabiesProblem, latestByType, petVaccineSummary, vaccineRecordStatus } from '@/domain/vaccines';
import { makeVaccine } from './helpers';

const today = new Date(2026, 5, 15, 15, 30);

describe('vaccine record status', () => {
  it('ok / expiring / expired with boundary at exactly alert days', () => {
    expect(vaccineRecordStatus({ expiresOn: '2026-07-15' }, today, 30)).toBe('expiring'); // exactly 30
    expect(vaccineRecordStatus({ expiresOn: '2026-07-16' }, today, 30)).toBe('ok'); // 31
    expect(vaccineRecordStatus({ expiresOn: '2026-06-15' }, today, 30)).toBe('expiring'); // today
    expect(vaccineRecordStatus({ expiresOn: '2026-06-14' }, today, 30)).toBe('expired');
    expect(daysUntilExpiry('2026-07-15', today)).toBe(30);
  });
  it('alert days of 0 means only expiring on the day itself', () => {
    expect(vaccineRecordStatus({ expiresOn: '2026-06-16' }, today, 0)).toBe('ok');
  });
});

describe('pet vaccine summary', () => {
  it('ok when rabies valid', () => {
    const s = petVaccineSummary([makeVaccine({ expiresOn: '2027-06-01' })], today, 30);
    expect(s.status).toBe('ok');
    expect(s.rabies).toBe('ok');
    expect(hasRabiesProblem(s)).toBe(false);
  });
  it('expiring', () => {
    expect(petVaccineSummary([makeVaccine({ expiresOn: '2026-07-01' })], today, 30).status).toBe('expiring');
  });
  it('expired', () => {
    const s = petVaccineSummary([makeVaccine({ expiresOn: '2026-01-01' })], today, 30);
    expect(s.status).toBe('expired');
    expect(hasRabiesProblem(s)).toBe(true);
  });
  it('missing rabies', () => {
    const s = petVaccineSummary([makeVaccine({ type: 'distemper', expiresOn: '2027-01-01' })], today, 30);
    expect(s.status).toBe('missing_rabies');
    expect(s.rabies).toBe('missing');
    expect(hasRabiesProblem(s)).toBe(true);
    expect(petVaccineSummary([], today, 30).status).toBe('missing_rabies');
  });
  it('newer rabies supersedes an expired one; deleted ignored', () => {
    const vs = [
      makeVaccine({ id: 'old', expiresOn: '2025-01-01' }),
      makeVaccine({ id: 'new', expiresOn: '2027-01-01' }),
      makeVaccine({ id: 'del', type: 'parvo', expiresOn: '2020-01-01', deletedAt: '2026-01-01T00:00:00Z' }),
    ];
    expect(latestByType(vs).map((v) => v.id)).toEqual(['new']);
    expect(petVaccineSummary(vs, today, 30).status).toBe('ok');
  });
  it('expired non-rabies vaccine beats missing rabies', () => {
    const s = petVaccineSummary([makeVaccine({ type: 'bordetella', expiresOn: '2026-01-01' })], today, 30);
    expect(s.status).toBe('expired');
    expect(s.problems).toHaveLength(1);
  });
  it('other vaccines are distinguished by notes', () => {
    const vs = [makeVaccine({ id: 'a', type: 'other', notes: 'Lepto', expiresOn: '2027-01-01' }), makeVaccine({ id: 'b', type: 'other', notes: 'Flu', expiresOn: '2027-01-01' })];
    expect(latestByType(vs)).toHaveLength(2);
  });
});
