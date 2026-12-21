import { normalizePhone } from './format';

export const TEMPLATE_PLACEHOLDERS = [
  'ownerFirstName',
  'petName',
  'petNames',
  'businessName',
  'groomerName',
  'date',
  'time',
  'weeksSince',
  'phone',
] as const;
export type TemplatePlaceholder = (typeof TEMPLATE_PLACEHOLDERS)[number];
export type TemplateValues = Partial<Record<TemplatePlaceholder, string | number | null | undefined>>;

/**
 * Fill {placeholders} in a template. Missing / null / undefined values (and unknown
 * placeholders) render as empty text, never as "{placeholder}" or "undefined".
 * Whitespace left behind by empty values is tidied up.
 */
export function fillTemplate(template: string, values: TemplateValues): string {
  const out = template.replace(/\{(\w+)\}/g, (_m, key: string) => {
    const v = (values as Record<string, unknown>)[key];
    if (v === null || v === undefined) return '';
    const s = String(v);
    return s === 'undefined' || s === 'null' ? '' : s;
  });
  return out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?])/g, '$1')
    .trim();
}

/** "Bella", "Bella and Max", "Bella, Max and Rocky" */
export function joinNames(names: string[]): string {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] ?? '';
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/** E.164 for US numbers: "5551234567" -> "+15551234567". Non-US lengths pass through as digits. */
export function toE164(phone: string): string {
  const d = normalizePhone(phone);
  if (d.length === 10) return `+1${d}`;
  return d ? `+${d}` : '';
}

/**
 * Build an `sms:` link with a pre-filled body.
 *
 * We use the form `sms:+15551234567?&body=...`. iOS historically expects `&body=`
 * and Android expects `?body=`; `?&body=` satisfies both: Android reads the query
 * string (an empty first parameter is ignored) and iOS finds `&body=`.
 * The body is encoded with encodeURIComponent so spaces, `&`, `#`, newlines and
 * emoji survive intact.
 */
export function buildSmsLink(phone: string, body: string): string {
  return `sms:${toE164(phone)}?&body=${encodeURIComponent(body)}`;
}

export function buildTelLink(phone: string): string {
  return `tel:${toE164(phone)}`;
}

export function buildMailtoLink(email: string, subject?: string, body?: string): string {
  const params: string[] = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${email}${params.length ? `?${params.join('&')}` : ''}`;
}

/** Decode the body from an sms: link (used by tests and previews). */
export function parseSmsLink(link: string): { number: string; body: string } {
  const m = /^sms:([^?]*)\?&body=(.*)$/.exec(link);
  if (!m) return { number: '', body: '' };
  return { number: m[1], body: decodeURIComponent(m[2]) };
}
