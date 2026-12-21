import { format, isValid, parseISO } from 'date-fns';

/** Strip everything but digits; drop a leading US country code "1" on 11-digit numbers. */
export function normalizePhone(input: string | null | undefined): string {
  const digits = (input ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

export function isValidPhone(input: string | null | undefined): boolean {
  return normalizePhone(input).length === 10;
}

/** Display a phone number in US format: (555) 123-4567. Partial input is formatted progressively. */
export function formatPhone(input: string | null | undefined): string {
  const d = normalizePhone(input);
  if (!d) return '';
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  if (d.length <= 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return d;
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Format integer cents as USD: 123450 -> "$1,234.50". */
export function formatCurrency(cents: number): string {
  return usd.format((Number.isFinite(cents) ? cents : 0) / 100);
}

/** Parse a user-typed dollar amount into integer cents. Invalid -> 0. */
export function dollarsToCents(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === '') return 0;
  const n = typeof input === 'number' ? input : Number(String(input).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function centsToDollarsString(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === 'string' ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

/** MM/DD/YYYY */
export function formatDate(value: Date | string | null | undefined): string {
  const d = toDate(value);
  return d ? format(d, 'MM/dd/yyyy') : '';
}

/** 12-hour time, e.g. 9:30 AM */
export function formatTime(value: Date | string | null | undefined): string {
  const d = toDate(value);
  return d ? format(d, 'h:mm a') : '';
}

export function formatDateTime(value: Date | string | null | undefined): string {
  const d = toDate(value);
  return d ? `${format(d, 'MM/dd/yyyy')} ${format(d, 'h:mm a')}` : '';
}

/** Local calendar date as YYYY-MM-DD (for <input type="date"> and date-only fields). */
export function toISODate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fullName(p: { firstName?: string; lastName?: string } | null | undefined): string {
  if (!p) return '';
  return [p.firstName, p.lastName].filter(Boolean).join(' ');
}

export function formatAddress(
  a: { street?: string; city?: string; state?: string; zip?: string } | null | undefined,
): string {
  if (!a) return '';
  const cityLine = [a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [a.street, cityLine].filter(Boolean).join(', ');
}

export function mapsUrl(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address)}`;
}
