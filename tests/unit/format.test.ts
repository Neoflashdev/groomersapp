import {
  centsToDollarsString, dollarsToCents, formatAddress, formatBytes, formatCurrency, formatDate,
  formatDateTime, formatDuration, formatPhone, formatTime, fullName, isValidPhone, mapsUrl,
  normalizePhone, toDate, toISODate,
} from '@/domain/format';

describe('phone', () => {
  it('normalizes to digits and strips US country code', () => {
    expect(normalizePhone('(555) 123-4567')).toBe('5551234567');
    expect(normalizePhone('+1 555.123.4567')).toBe('5551234567');
    expect(normalizePhone(undefined)).toBe('');
  });
  it('validates 10 digits', () => {
    expect(isValidPhone('555-123-4567')).toBe(true);
    expect(isValidPhone('555-1234')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });
  it('formats US style, progressively', () => {
    expect(formatPhone('5551234567')).toBe('(555) 123-4567');
    expect(formatPhone('15551234567')).toBe('(555) 123-4567');
    expect(formatPhone('555')).toBe('555');
    expect(formatPhone('55512')).toBe('(555) 12');
    expect(formatPhone('')).toBe('');
    expect(formatPhone('123456789012')).toBe('123456789012');
  });
});

describe('currency', () => {
  it('formats cents as USD', () => {
    expect(formatCurrency(123450)).toBe('$1,234.50');
    expect(formatCurrency(0)).toBe('$0.00');
    expect(formatCurrency(5)).toBe('$0.05');
    expect(formatCurrency(Number.NaN)).toBe('$0.00');
  });
  it('parses dollars to cents', () => {
    expect(dollarsToCents('12.50')).toBe(1250);
    expect(dollarsToCents('$1,234.56')).toBe(123456);
    expect(dollarsToCents(0.1 + 0.2)).toBe(30);
    expect(dollarsToCents('abc')).toBe(0);
    expect(dollarsToCents('')).toBe(0);
    expect(dollarsToCents(null)).toBe(0);
    expect(centsToDollarsString(1250)).toBe('12.50');
  });
});

describe('dates', () => {
  it('formats MM/DD/YYYY and 12-hour time', () => {
    const d = new Date(2026, 2, 5, 14, 7);
    expect(formatDate(d)).toBe('03/05/2026');
    expect(formatTime(d)).toBe('2:07 PM');
    expect(formatDateTime(d)).toBe('03/05/2026 2:07 PM');
    expect(formatDate('2026-12-25')).toBe('12/25/2026');
    expect(formatTime(new Date(2026, 0, 1, 0, 30))).toBe('12:30 AM');
    expect(toISODate(d)).toBe('2026-03-05');
  });
  it('handles empty and invalid values', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate('garbage')).toBe('');
    expect(formatTime(undefined)).toBe('');
    expect(formatDateTime('')).toBe('');
    expect(toDate('nope')).toBeNull();
  });
});

describe('misc', () => {
  it('formats durations, bytes, names, addresses', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 hr');
    expect(formatDuration(90)).toBe('1 hr 30 min');
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.00 GB');
    expect(fullName({ firstName: 'Ann', lastName: 'Lee' })).toBe('Ann Lee');
    expect(fullName(null)).toBe('');
    expect(formatAddress({ street: '1 Main St', city: 'Austin', state: 'TX', zip: '78701' })).toBe(
      '1 Main St, Austin, TX 78701',
    );
    expect(formatAddress(null)).toBe('');
    expect(mapsUrl('1 Main St, Austin')).toBe('https://maps.google.com/?q=1%20Main%20St%2C%20Austin');
  });
});
