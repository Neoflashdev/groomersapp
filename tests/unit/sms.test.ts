import { buildMailtoLink, buildSmsLink, buildTelLink, fillTemplate, joinNames, parseSmsLink, toE164 } from '@/domain/sms';
import { DEFAULT_TEMPLATES } from '@/domain/defaults';

describe('sms links', () => {
  it('builds sms:NUMBER?&body= with E.164', () => {
    expect(buildSmsLink('(555) 123-4567', 'Hi there')).toBe('sms:+15551234567?&body=Hi%20there');
  });
  it('encodes special characters and emoji', () => {
    const body = "Bella's groom & bath #1? 50% off 🐶🛁\nSee you!";
    const link = buildSmsLink('5551234567', body);
    expect(link).not.toContain(' ');
    expect(link).not.toContain('#');
    expect(link).toContain('%26');
    expect(link).toContain('%F0%9F%90%B6');
    expect(parseSmsLink(link)).toEqual({ number: '+15551234567', body });
  });
  it('tel and mailto links', () => {
    expect(buildTelLink('555-123-4567')).toBe('tel:+15551234567');
    expect(buildMailtoLink('a@b.com')).toBe('mailto:a@b.com');
    expect(buildMailtoLink('a@b.com', 'Hi & hello', 'Body')).toBe('mailto:a@b.com?subject=Hi%20%26%20hello&body=Body');
  });
  it('E.164 edge cases', () => {
    expect(toE164('')).toBe('');
    expect(toE164('12345')).toBe('+12345');
    expect(parseSmsLink('tel:123')).toEqual({ number: '', body: '' });
  });
});

describe('templates', () => {
  it('fills all placeholders', () => {
    const out = fillTemplate(DEFAULT_TEMPLATES.rebook, { ownerFirstName: 'Ann', petName: 'Bella', weeksSince: 7, groomerName: 'Sam', businessName: 'Paws' });
    expect(out).toBe("Hi Ann! It's been 7 weeks since Bella's last groom. Want me to save a spot for you? – Sam, Paws");
  });
  it('appointment template with several pets', () => {
    const out = fillTemplate(DEFAULT_TEMPLATES.appointment, { ownerFirstName: 'Ann', petNames: joinNames(['Bella', 'Max']), businessName: 'Paws', date: '06/20/2026', time: '9:00 AM' });
    expect(out).toBe('Hi Ann, just a reminder that Bella and Max is booked with Paws on 06/20/2026 at 9:00 AM. Reply C to confirm. Thanks!');
  });
  it('missing values render empty, never {placeholder} or undefined', () => {
    const out = fillTemplate('Hi {ownerFirstName}, {petName} {unknownThing} - {groomerName}!', { ownerFirstName: undefined, petName: null as unknown as string });
    expect(out).not.toMatch(/[{}]|undefined|null/);
    expect(out).toBe('Hi, -!');
    expect(fillTemplate('{phone}', { phone: 'undefined' })).toBe('');
  });
  it('joinNames', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
});
