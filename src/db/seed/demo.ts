/**
 * Demo data: realistic, clearly fictional records.
 * Pure and deterministic for a given `now` (seeded PRNG), so tests can import it and
 * compute expected values. Uses 555-01xx phone numbers (reserved for fiction).
 * Photo records are listed in `photoPlan`; the browser loader renders them.
 */
import { addDays, addMinutes, setHours, setMinutes, startOfDay, subDays } from 'date-fns';
import type {
  Acknowledgment,
  Appointment,
  CoatCondition,
  GroomNote,
  Owner,
  Payment,
  PaymentLine,
  PaymentMethod,
  Pet,
  Service,
  Settings,
  Vaccine,
  VaccineType,
} from '../schema';
import { DEFAULT_SERVICES, defaultSettings } from '@/domain/defaults';
import { calculatePrice } from '@/domain/pricing';
import { computeTotals, tipFromPercent } from '@/domain/payments';
import { toISODate } from '@/domain/format';

export interface DemoPhotoPlan {
  id: string;
  label: string;
  color: string;
  kind: 'profile' | 'before' | 'after';
}

export interface DemoData {
  owners: Owner[];
  pets: Pet[];
  vaccines: Vaccine[];
  services: Service[];
  appointments: Appointment[];
  groomNotes: GroomNote[];
  acknowledgments: Acknowledgment[];
  payments: Payment[];
  settings: Settings;
  photoPlan: DemoPhotoPlan[];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PetSpec {
  name: string;
  breed: string;
  species?: 'dog' | 'cat';
  sex: 'male' | 'female';
  weightLb: number;
  coat: string;
  color: string;
  flags?: Pet['behaviorFlags'];
  behaviorNotes?: string;
  allergies?: string;
  ageYears: number;
  /** rabies: days until expiry (negative = expired); null = missing */
  rabies: number | null;
  extra?: Array<{ type: VaccineType; days: number; notes?: string }>;
  photo?: string;
}

interface OwnerSpec {
  first: string;
  last: string;
  street: string;
  city: string;
  pets: PetSpec[];
  visits: number;
  gapDays: number;
  lastDaysAgo: number;
  intervalWeeks: number;
  upcoming: { daysAhead: number; hour: number; mobile?: boolean } | null;
  noShowDaysAgo?: number;
  preferred?: Owner['preferredContact'];
}

const OWNER_SPECS: OwnerSpec[] = [
  { first: 'Ava', last: 'Testwood', street: '101 Maple Ln', city: 'Springfield', visits: 5, gapDays: 21, lastDaysAgo: 10, intervalWeeks: 3, upcoming: { daysAhead: 3, hour: 10, mobile: true },
    pets: [
      { name: 'Biscuit', breed: 'Goldendoodle', sex: 'male', weightLb: 45, coat: 'curly', color: 'Apricot', ageYears: 4, rabies: 300, extra: [{ type: 'bordetella', days: 150 }], photo: '#e8b57a' },
      { name: 'Maple', breed: 'Toy Poodle', sex: 'female', weightLb: 8, coat: 'curly', color: 'Red', ageYears: 6, rabies: 210, flags: ['nervous'], behaviorNotes: 'Shaky with the dryer, use low heat.' },
    ] },
  { first: 'Ben', last: 'Sampleton', street: '22 Oak Ct', city: 'Riverton', visits: 4, gapDays: 21, lastDaysAgo: 50, intervalWeeks: 6, upcoming: null, noShowDaysAgo: 20,
    pets: [{ name: 'Koda', breed: 'Siberian Husky', sex: 'male', weightLb: 55, coat: 'double', color: 'Gray/white', ageYears: 3, rabies: -15, flags: ['no-dryer'], behaviorNotes: 'Hand dry only, dislikes the blaster.', photo: '#8a9bb0' }] },
  { first: 'Cara', last: 'Mockford', street: '7 Birch Rd', city: 'Springfield', visits: 4, gapDays: 28, lastDaysAgo: 20, intervalWeeks: 4, upcoming: { daysAhead: 1, hour: 9 },
    pets: [
      { name: 'Lulu', breed: 'Shih Tzu', sex: 'female', weightLb: 12, coat: 'long', color: 'Gold/white', ageYears: 8, rabies: 12, flags: ['senior'], photo: '#d9b38c' },
      { name: 'Bean', breed: 'Shih Tzu', sex: 'male', weightLb: 14, coat: 'long', color: 'Black/white', ageYears: 5, rabies: 400 },
    ] },
  { first: 'Dan', last: 'Fakely', street: '55 Cedar St', city: 'Lakeside', visits: 4, gapDays: 19, lastDaysAgo: 60, intervalWeeks: 8, upcoming: null, noShowDaysAgo: 35, preferred: 'call',
    pets: [{ name: 'Duke', breed: 'Labrador Retriever', sex: 'male', weightLb: 70, coat: 'short', color: 'Yellow', ageYears: 7, rabies: 500, flags: ['good'] }] },
  { first: 'Eve', last: 'Placeholder', street: '9 Elm Way', city: 'Riverton', visits: 3, gapDays: 35, lastDaysAgo: 40, intervalWeeks: 6, upcoming: null,
    pets: [
      { name: 'Rosie', breed: 'Standard Poodle', sex: 'female', weightLb: 50, coat: 'curly', color: 'White', ageYears: 5, rabies: 250, photo: '#f2efe9' },
      { name: 'Pip', breed: 'Yorkshire Terrier', sex: 'male', weightLb: 6, coat: 'long', color: 'Black/tan', ageYears: 2, rabies: null },
    ] },
  { first: 'Finn', last: 'Exampleson', street: '310 Pine Ave', city: 'Lakeside', visits: 3, gapDays: 40, lastDaysAgo: 15, intervalWeeks: 8, upcoming: { daysAhead: 20, hour: 13 },
    pets: [{ name: 'Nova', breed: 'Siberian Husky', sex: 'female', weightLb: 48, coat: 'double', color: 'Black/white', ageYears: 4, rabies: 330 }] },
  { first: 'Gail', last: 'Demoson', street: '14 Willow Dr', city: 'Springfield', visits: 3, gapDays: 30, lastDaysAgo: 7, intervalWeeks: 4, upcoming: { daysAhead: 0, hour: 14 },
    pets: [
      { name: 'Teddy', breed: 'Maltese', sex: 'male', weightLb: 9, coat: 'long', color: 'White', ageYears: 9, rabies: 90, flags: ['senior', 'good'] },
      { name: 'Coco', breed: 'Bichon Frise', sex: 'female', weightLb: 15, coat: 'curly', color: 'White', ageYears: 3, rabies: 180, allergies: 'Oatmeal shampoo' },
    ] },
  { first: 'Hal', last: 'Notreal', street: '88 Aspen Blvd', city: 'Riverton', visits: 3, gapDays: 24, lastDaysAgo: 70, intervalWeeks: 6, upcoming: null,
    pets: [{ name: 'Ranger', breed: 'Golden Retriever', sex: 'male', weightLb: 75, coat: 'double', color: 'Golden', ageYears: 6, rabies: 280, photo: '#d4a24c' }] },
  { first: 'Iris', last: 'Pretendo', street: '3 Spruce Pl', city: 'Lakeside', visits: 3, gapDays: 30, lastDaysAgo: 25, intervalWeeks: 6, upcoming: { daysAhead: 6, hour: 11, mobile: true },
    pets: [
      { name: 'Ollie', breed: 'Labradoodle', sex: 'male', weightLb: 60, coat: 'curly', color: 'Chocolate', ageYears: 2, rabies: 365, extra: [{ type: 'bordetella', days: 20 }], flags: ['bites', 'muzzle'], behaviorNotes: 'Muzzle for nails. Fine for the rest.' },
      { name: 'Mochi', breed: 'Persian', species: 'cat', sex: 'female', weightLb: 10, coat: 'long', color: 'Cream', ageYears: 7, rabies: null, extra: [{ type: 'other', days: 200, notes: 'FVRCP' }] },
    ] },
  { first: 'Jack', last: 'Imaginary', street: '61 Hickory Ln', city: 'Springfield', visits: 3, gapDays: 35, lastDaysAgo: 12, intervalWeeks: 6, upcoming: { daysAhead: 10, hour: 15 },
    pets: [{ name: 'Zeus', breed: 'Miniature Schnauzer', sex: 'male', weightLb: 18, coat: 'wire', color: 'Salt & pepper', ageYears: 5, rabies: 220, extra: [{ type: 'distemper', days: -40 }] }] },
  { first: 'Kim', last: 'Fictional', street: '45 Poplar St', city: 'Riverton', visits: 3, gapDays: 28, lastDaysAgo: 33, intervalWeeks: 5, upcoming: null,
    pets: [
      { name: 'Sadie', breed: 'Cocker Spaniel', sex: 'female', weightLb: 28, coat: 'long', color: 'Buff', ageYears: 6, rabies: 140 },
      { name: 'Max', breed: 'Miniature Poodle', sex: 'male', weightLb: 14, coat: 'curly', color: 'Silver', ageYears: 4, rabies: 25 },
    ] },
  { first: 'Leo', last: 'Madeup', street: '200 Walnut Rd', city: 'Lakeside', visits: 2, gapDays: 42, lastDaysAgo: 46, intervalWeeks: 6, upcoming: null,
    pets: [{ name: 'Bear', breed: 'Newfoundland', sex: 'male', weightLb: 120, coat: 'double', color: 'Black', ageYears: 5, rabies: 160, flags: ['good'] }] },
];

const STYLES = ['Teddy bear face, 1/2" body', 'Kennel cut', 'Lamb cut', 'Bath & brush out', 'Puppy cut', 'Breed trim', 'De-shed & tidy'];
const BLADES = ['#7F', '#4F', '#10', '#4 + 1/2" comb', '#5F', '#30 + 3/4" comb', 'Scissor finish'];
const BEHAVIOR = ['Great, calm on the table', 'A little wiggly for feet', 'Nervous at first, settled down', 'Perfect angel', 'Did not love the nail grinder'];
const METHODS: PaymentMethod[] = ['cash', 'card', 'card', 'venmo', 'zelle', 'cash', 'check'];

export function buildDemoData(now: Date, seed = 20240601): DemoData {
  const rnd = mulberry32(seed);
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length)];
  const id = () => {
    const h = Array.from({ length: 32 }, () => Math.floor(rnd() * 16).toString(16));
    h[12] = '4';
    h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
    const s = h.join('');
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
  };
  const today = startOfDay(now);
  const created = subDays(today, 130).toISOString();
  const rec = () => ({ id: id(), createdAt: created, updatedAt: created, deletedAt: null });
  const at = (daysAgo: number, hour: number, min = 0) =>
    setMinutes(setHours(subDays(today, daysAgo), hour), min);

  const settings: Settings = {
    ...defaultSettings(created),
    businessName: 'Happy Tails Grooming',
    groomerName: 'Sam',
    phone: '5555550100',
    email: 'hello@happytails.example',
    address: { street: '500 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
  };

  const services: Service[] = DEFAULT_SERVICES.map((s) => ({ ...rec(), ...s, active: true }));
  const byName = (n: string) => services.find((s) => s.name === n)!;
  const full = byName('Full groom');
  const bath = byName('Bath & tidy');
  const addonPool = services.filter((s) => s.category === 'addon');

  const owners: Owner[] = [];
  const pets: Pet[] = [];
  const vaccines: Vaccine[] = [];
  const appointments: Appointment[] = [];
  const groomNotes: GroomNote[] = [];
  const payments: Payment[] = [];
  const photoPlan: DemoPhotoPlan[] = [];
  const hours = [9, 10, 11, 13, 14, 15];

  OWNER_SPECS.forEach((os, oi) => {
    const owner: Owner = {
      ...rec(),
      firstName: os.first,
      lastName: os.last,
      phone: `55555501${String(oi + 1).padStart(2, '0')}`,
      email: `${os.first.toLowerCase()}.${os.last.toLowerCase()}@example.com`,
      address: { street: os.street, city: os.city, state: 'IL', zip: `627${String(10 + oi).padStart(2, '0')}` },
      emergencyContactName: `${pick(['Pat', 'Chris', 'Robin', 'Jordan', 'Casey'])} ${os.last}`,
      emergencyContactPhone: `55555501${String(50 + oi).padStart(2, '0')}`,
      preferredContact: os.preferred ?? 'text',
      notes: oi === 0 ? 'Gate code 1234. Prefers mornings.' : '',
      noShowCount: os.noShowDaysAgo !== undefined ? 1 : 0,
    };
    owners.push(owner);

    const ownerPets: Pet[] = os.pets.map((ps) => {
      const photoId = ps.photo ? id() : null;
      const pet: Pet = {
        ...rec(),
        ownerId: owner.id,
        name: ps.name,
        species: ps.species ?? 'dog',
        breed: ps.breed,
        sex: ps.sex,
        spayedNeutered: true,
        birthDate: null,
        ageYears: ps.ageYears,
        weightLb: ps.weightLb,
        coatTypeId: ps.coat,
        color: ps.color,
        microchip: '',
        vetName: pick(['Springfield Animal Clinic', 'Riverton Vet Care', 'Lakeside Pet Hospital']),
        vetPhone: `55555501${String(80 + (oi % 10)).padStart(2, '0')}`,
        allergies: ps.allergies ?? '',
        healthNotes: '',
        medications: '',
        behaviorFlags: ps.flags ?? [],
        behaviorNotes: ps.behaviorNotes ?? '',
        rebookIntervalWeeks: os.intervalWeeks,
        photoId,
        active: true,
        snoozedUntil: null,
      };
      if (photoId) photoPlan.push({ id: photoId, label: ps.name, color: ps.photo!, kind: 'profile' });
      if (ps.rabies !== null) {
        vaccines.push({
          ...rec(),
          petId: pet.id,
          type: 'rabies',
          dateGiven: toISODate(addDays(today, ps.rabies - 365)),
          expiresOn: toISODate(addDays(today, ps.rabies)),
          certificatePhotoId: null,
          notes: '',
        });
      }
      for (const ex of ps.extra ?? []) {
        vaccines.push({
          ...rec(),
          petId: pet.id,
          type: ex.type,
          dateGiven: toISODate(addDays(today, ex.days - 365)),
          expiresOn: toISODate(addDays(today, ex.days)),
          certificatePhotoId: null,
          notes: ex.notes ?? '',
        });
      }
      pets.push(pet);
      return pet;
    });

    // Past completed visits
    for (let v = 0; v < os.visits; v++) {
      const daysAgo = os.lastDaysAgo + v * os.gapDays;
      const hour = hours[(oi + v) % hours.length];
      const start = at(daysAgo, hour, v % 2 ? 30 : 0);
      const plannedPets = ownerPets.map((p) => ({
        petId: p.id,
        baseServiceId: (p.coatTypeId === 'short' || p.coatTypeId === 'double') && v % 2 ? bath.id : full.id,
        addonIds: rnd() < 0.5 ? [pick(addonPool).id] : [],
        coatCondition: (rnd() < 0.15 ? 'light_matting' : rnd() < 0.05 ? 'moderate_matting' : 'good') as CoatCondition,
      }));
      const duration = 60 + 30 * ownerPets.length;
      const appt: Appointment = {
        ...rec(),
        petIds: ownerPets.map((p) => p.id),
        ownerId: owner.id,
        start: start.toISOString(),
        durationMinutes: duration,
        status: 'completed',
        plannedServiceIds: plannedPets.flatMap((pp) => [pp.baseServiceId!, ...pp.addonIds]),
        plannedPets,
        notes: '',
        isMobile: false,
        address: null,
        reminderSentAt: null,
      };
      appointments.push(appt);

      const lines: PaymentLine[] = [];
      plannedPets.forEach((pp, pi) => {
        const p = ownerPets[pi];
        const base = services.find((s) => s.id === pp.baseServiceId)!;
        const addons = pp.addonIds.map((aid) => services.find((s) => s.id === aid)!);
        const b = calculatePrice(
          { weightLb: p.weightLb, coatTypeId: p.coatTypeId, condition: pp.coatCondition, baseService: base, addons },
          settings,
        );
        lines.push({ serviceName: base.name, petName: p.name, amount: b.base + b.coatAdj + b.rounding });
        if (b.matting) lines.push({ serviceName: 'Matting surcharge', petName: p.name, amount: b.matting });
        b.addons.forEach((a) => lines.push({ serviceName: a.name, petName: p.name, amount: a.amount }));

        const before: string[] = [];
        const after: string[] = [];
        if (v === 0 && p.photoId) {
          const bId = id();
          const aId = id();
          before.push(bId);
          after.push(aId);
          photoPlan.push({ id: bId, label: `${p.name} before`, color: '#9c8a74', kind: 'before' });
          photoPlan.push({ id: aId, label: `${p.name} after`, color: photoPlan.find((x) => x.id === p.photoId)!.color, kind: 'after' });
        }
        groomNotes.push({
          ...rec(),
          appointmentId: appt.id,
          petId: p.id,
          style: pick(STYLES),
          bladeOrComb: pick(BLADES),
          coatCondition: pp.coatCondition,
          behaviorDuringGroom: pick(BEHAVIOR),
          timeTakenMinutes: 45 + Math.floor(rnd() * 6) * 10,
          beforePhotoIds: before,
          afterPhotoIds: after,
          notes: '',
        });
      });
      const discount = rnd() < 0.1 ? 500 : 0;
      const pre = computeTotals(lines, discount, 0);
      const tipPct = pick([0, 10, 15, 18, 20, 20, 25]);
      const tip = tipFromPercent(pre.afterDiscount, tipPct);
      const totals = computeTotals(lines, discount, tip);
      payments.push({
        ...rec(),
        appointmentId: appt.id,
        lines,
        discount: totals.discount,
        tip: totals.tip,
        total: totals.total,
        method: pick(METHODS),
        paidAt: addMinutes(start, duration).toISOString(),
        note: '',
      });
    }

    if (os.noShowDaysAgo !== undefined) {
      appointments.push({
        ...rec(),
        petIds: ownerPets.map((p) => p.id),
        ownerId: owner.id,
        start: at(os.noShowDaysAgo, 10).toISOString(),
        durationMinutes: 90,
        status: 'no_show',
        plannedServiceIds: [full.id],
        plannedPets: ownerPets.map((p) => ({ petId: p.id, baseServiceId: full.id, addonIds: [], coatCondition: 'good' })),
        notes: '',
        isMobile: false,
        address: null,
        reminderSentAt: null,
      });
    }

    if (os.upcoming) {
      const start = setMinutes(setHours(addDays(today, os.upcoming.daysAhead), os.upcoming.hour), 0);
      const plannedPets = ownerPets.map((p) => ({
        petId: p.id,
        baseServiceId: full.id,
        addonIds: [addonPool[0].id],
        coatCondition: 'good' as CoatCondition,
      }));
      appointments.push({
        ...rec(),
        petIds: ownerPets.map((p) => p.id),
        ownerId: owner.id,
        start: start.toISOString(),
        durationMinutes: 60 + 30 * ownerPets.length,
        status: 'booked',
        plannedServiceIds: plannedPets.flatMap((pp) => [pp.baseServiceId, ...pp.addonIds]),
        plannedPets,
        notes: os.upcoming.mobile ? 'Park in the driveway.' : '',
        isMobile: !!os.upcoming.mobile,
        address: os.upcoming.mobile ? { ...owner.address } : null,
        reminderSentAt: null,
      });
    }
  });

  return {
    owners,
    pets,
    vaccines,
    services,
    appointments,
    groomNotes,
    acknowledgments: [],
    payments,
    settings,
    photoPlan,
  };
}
