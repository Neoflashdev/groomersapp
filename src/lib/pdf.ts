import type { jsPDF as JsPDF } from 'jspdf';
import type { Acknowledgment, Appointment, Owner, Payment, Pet, Settings } from '@/db/schema';
import {
  formatAddress,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPhone,
  fullName,
} from '@/domain/format';
import { computeTotals } from '@/domain/payments';
import { fillTemplate } from '@/domain/sms';
import { APP_NAME } from '@/config';

/** jsPDF's built-in fonts only cover Latin-1: replace smart punctuation and drop the rest. */
export function pdfText(s: string): string {
  return s
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    // eslint-disable-next-line no-control-regex -- intentionally keep tab/newline, drop other non-Latin-1
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

async function newDoc(): Promise<JsPDF> {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ unit: 'pt', format: 'letter' });
}

const M = 54; // margin
class Writer {
  y = M;
  constructor(public doc: JsPDF) {}
  get width() {
    return this.doc.internal.pageSize.getWidth() - M * 2;
  }
  ensure(h: number) {
    if (this.y + h > this.doc.internal.pageSize.getHeight() - M) {
      this.doc.addPage();
      this.y = M;
    }
  }
  text(s: string, opts: { size?: number; bold?: boolean; gap?: number; color?: number } = {}) {
    const size = opts.size ?? 11;
    this.doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    this.doc.setFontSize(size);
    this.doc.setTextColor(opts.color ?? 20);
    const lines = this.doc.splitTextToSize(pdfText(s), this.width) as string[];
    for (const line of lines) {
      this.ensure(size * 1.35);
      this.doc.text(line, M, this.y + size);
      this.y += size * 1.35;
    }
    this.y += opts.gap ?? 4;
  }
  row(left: string, right: string, opts: { bold?: boolean; size?: number } = {}) {
    const size = opts.size ?? 11;
    this.ensure(size * 1.5);
    this.doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    this.doc.setFontSize(size);
    this.doc.setTextColor(20);
    const leftLines = this.doc.splitTextToSize(pdfText(left), this.width - 110) as string[];
    this.doc.text(leftLines[0] ?? '', M, this.y + size);
    this.doc.text(pdfText(right), M + this.width, this.y + size, { align: 'right' });
    this.y += size * 1.5;
  }
  line() {
    this.ensure(10);
    this.doc.setDrawColor(180);
    this.doc.line(M, this.y + 4, M + this.width, this.y + 4);
    this.y += 12;
  }
  blank(label: string, lines = 1) {
    for (let i = 0; i < lines; i++) {
      this.ensure(28);
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(10);
      this.doc.setTextColor(80);
      if (i === 0) this.doc.text(pdfText(label), M, this.y + 10);
      this.doc.setDrawColor(150);
      this.doc.line(M, this.y + 24, M + this.width, this.y + 24);
      this.y += 30;
    }
  }
  filled(label: string, value: string) {
    if (!value) return this.blank(label);
    this.ensure(28);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(10);
    this.doc.setTextColor(80);
    this.doc.text(pdfText(label), M, this.y + 10);
    this.doc.setFontSize(11);
    this.doc.setTextColor(20);
    const v = (this.doc.splitTextToSize(pdfText(value), this.width) as string[])[0];
    this.doc.text(v, M, this.y + 23);
    this.doc.setDrawColor(150);
    this.doc.line(M, this.y + 26, M + this.width, this.y + 26);
    this.y += 32;
  }
  image(dataUrl: string, w: number, h: number) {
    this.ensure(h + 8);
    const fmt = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    this.doc.addImage(dataUrl, fmt, M, this.y, w, h);
    this.y += h + 8;
  }
}

function header(w: Writer, s: Settings, title: string) {
  w.text(s.businessName || APP_NAME, { size: 18, bold: true, gap: 0 });
  const contact = [s.groomerName, formatPhone(s.phone), s.email, formatAddress(s.address)].filter(Boolean).join('  |  ');
  if (contact) w.text(contact, { size: 9, color: 80, gap: 6 });
  w.line();
  w.text(title, { size: 15, bold: true, gap: 8 });
}

export async function receiptPdf(args: {
  payment: Payment;
  appointment: Appointment;
  owner: Owner | undefined;
  pets: Pet[];
  settings: Settings;
}): Promise<{ doc: JsPDF; fileName: string }> {
  const { payment, appointment, owner, pets, settings } = args;
  const doc = await newDoc();
  const w = new Writer(doc);
  header(w, settings, 'Receipt');
  w.row('Date', formatDate(payment.paidAt));
  w.row('Client', fullName(owner));
  w.row('Pets', pets.map((p) => p.name).join(', '));
  w.row('Appointment', formatDateTime(appointment.start));
  w.line();
  for (const l of payment.lines) w.row(`${l.serviceName}${l.petName ? ` - ${l.petName}` : ''}`, formatCurrency(l.amount));
  w.line();
  const t = computeTotals(payment.lines, payment.discount, payment.tip);
  w.row('Subtotal', formatCurrency(t.subtotal));
  if (t.discount) w.row('Discount', `-${formatCurrency(t.discount)}`);
  w.row('Tip', formatCurrency(t.tip));
  w.row('Total', formatCurrency(payment.total), { bold: true, size: 13 });
  w.row('Paid by', payment.method.charAt(0).toUpperCase() + payment.method.slice(1));
  if (payment.note) w.text(`Note: ${payment.note}`, { size: 10 });
  w.y += 10;
  if (settings.receiptFooter) w.text(settings.receiptFooter, { size: 10, color: 60 });
  const fileName = `receipt-${formatDate(payment.paidAt).replace(/\//g, '-')}-${(owner?.lastName || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
  return { doc, fileName };
}

export async function intakeFormPdf(settings: Settings, owner?: Owner, pet?: Pet): Promise<{ doc: JsPDF; fileName: string }> {
  const doc = await newDoc();
  const w = new Writer(doc);
  header(w, settings, 'New Client Intake Form');
  w.text('Owner', { bold: true, size: 12 });
  w.filled('Name', fullName(owner));
  w.filled('Phone', formatPhone(owner?.phone));
  w.filled('Email', owner?.email ?? '');
  w.filled('Address', formatAddress(owner?.address));
  w.filled('Emergency contact (name and phone)', owner ? [owner.emergencyContactName, formatPhone(owner.emergencyContactPhone)].filter(Boolean).join(' ') : '');
  w.filled('Preferred contact (text / call / email)', owner?.preferredContact ?? '');
  w.y += 6;
  w.text('Pet', { bold: true, size: 12 });
  w.filled('Name', pet?.name ?? '');
  w.filled('Breed / species', pet ? [pet.breed, pet.species].filter(Boolean).join(', ') : '');
  w.filled('Sex / spayed or neutered', pet ? `${pet.sex}${pet.spayedNeutered ? ', spayed/neutered' : ''}` : '');
  w.filled('Age / birth date', pet ? (pet.birthDate ? formatDate(pet.birthDate) : pet.ageYears !== null ? `${pet.ageYears} years` : '') : '');
  w.filled('Weight (lb)', pet?.weightLb != null ? String(pet.weightLb) : '');
  w.filled('Color / microchip', pet ? [pet.color, pet.microchip].filter(Boolean).join(', ') : '');
  w.filled('Veterinarian (name and phone)', pet ? [pet.vetName, formatPhone(pet.vetPhone)].filter(Boolean).join(' ') : '');
  w.filled('Allergies', pet?.allergies ?? '');
  w.filled('Medications', pet?.medications ?? '');
  w.filled('Health notes', pet?.healthNotes ?? '');
  w.filled('Behavior notes (biting, nervous, dryer, etc.)', pet?.behaviorNotes ?? '');
  w.filled('Rabies vaccine expiry date', '');
  w.y += 10;
  w.blank('Owner signature and date');
  const fileName = pet ? `intake-${pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf` : 'intake-form-blank.pdf';
  return { doc, fileName };
}

export async function consentFormPdf(settings: Settings, owner?: Owner, pet?: Pet): Promise<{ doc: JsPDF; fileName: string }> {
  const doc = await newDoc();
  const w = new Writer(doc);
  header(w, settings, 'Grooming Release & Consent');
  w.filled('Owner name', fullName(owner));
  w.filled('Pet name', pet?.name ?? '');
  w.y += 4;
  w.text('Policies', { bold: true, size: 12 });
  w.text(settings.policiesText || '', { size: 10.5, gap: 10 });
  w.text(
    'By signing below, I confirm the information I provided is accurate, I have read and agree to the policies above, and I give permission for my pet to be groomed.',
    { size: 10.5, gap: 16 },
  );
  w.blank('Owner signature');
  w.blank('Date');
  const fileName = pet ? `consent-${pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf` : 'consent-form-blank.pdf';
  return { doc, fileName };
}

export async function acknowledgmentPdf(args: {
  ack: Acknowledgment;
  pet: Pet | undefined;
  owner: Owner | undefined;
  settings: Settings;
  signatureDataUrl: string | null;
  photoDataUrls: Array<{ url: string; w: number; h: number }>;
}): Promise<{ doc: JsPDF; fileName: string }> {
  const { ack, pet, owner, settings, signatureDataUrl, photoDataUrls } = args;
  const doc = await newDoc();
  const w = new Writer(doc);
  const kind = ack.kind.charAt(0).toUpperCase() + ack.kind.slice(1);
  header(w, settings, `${kind} Acknowledgment`);
  w.row('Pet', pet?.name ?? '');
  w.row('Owner', fullName(owner));
  w.row('Signed', formatDateTime(ack.signedAt));
  w.line();
  w.text(fillTemplate(ack.text, { petName: pet?.name }), { size: 11, gap: 12 });
  for (const p of photoDataUrls) {
    const maxW = 220;
    const scale = Math.min(1, maxW / p.w);
    w.image(p.url, p.w * scale, p.h * scale);
  }
  w.text(`Owner name: ${ack.ownerName}`, { size: 11, gap: 6 });
  if (signatureDataUrl) w.image(signatureDataUrl, 240, 80);
  const fileName = `acknowledgment-${(pet?.name ?? 'pet').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${formatDate(ack.signedAt).replace(/\//g, '-')}.pdf`;
  return { doc, fileName };
}

export async function savePdf(p: Promise<{ doc: JsPDF; fileName: string }>): Promise<string> {
  const { doc, fileName } = await p;
  doc.save(fileName);
  return fileName;
}
