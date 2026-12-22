import type { Settings } from '@/db/schema';

export const DEFAULT_TEMPLATES = {
  rebook:
    "Hi {ownerFirstName}! It's been {weeksSince} weeks since {petName}'s last groom. Want me to save a spot for you? – {groomerName}, {businessName}",
  appointment:
    'Hi {ownerFirstName}, just a reminder that {petNames} is booked with {businessName} on {date} at {time}. Reply C to confirm. Thanks!',
  vaccine:
    "Hi {ownerFirstName}, {petName}'s rabies certificate on file has expired. Could you text me a photo of the updated one before the next visit? Thanks! – {businessName}",
};

export const DEFAULT_ACK_TEMPLATES = {
  matting:
    "{petName} arrived with matting in the coat. Brushing out mats can be painful and can hurt the skin, so the safest option is to shave the matted areas short. Shaving may reveal skin irritation, redness or sores that were hidden under the mats. I understand and approve this, and I understand the coat will take time to grow back.",
  behavior:
    "{petName} showed difficult behavior during grooming (for example biting, snapping or extreme stress). To keep {petName} and the groomer safe, grooming may be stopped early or done with a muzzle, and the result may not be complete. I understand and agree.",
  health:
    'A health concern was noticed on {petName} during grooming. The groomer is not a veterinarian, and I am advised to have {petName} checked by my vet. I understand and agree.',
  general: 'I have been informed about the following regarding {petName}: ',
};

export const DEFAULT_POLICIES = `1. Pets must be current on rabies vaccination. A copy of the certificate is required.
2. Matted coats may need to be shaved short for the pet's comfort and safety. Extra charges apply for de-matting.
3. Please tell us about any health problems, allergies, or behavior concerns before the groom.
4. If a pet is aggressive or extremely stressed, we may stop the groom for safety. The full or partial price may apply.
5. In an emergency, we may take your pet to the nearest veterinarian at your expense.
6. Please give at least 24 hours notice to cancel. Repeated no-shows may require a deposit.
7. Photos of your pet may be taken for grooming records.`;

/** The groomer's own business name, not the app's. Fixed so renaming the app never changes stored or default data. */
export const DEFAULT_BUSINESS_NAME = 'My Grooming';

export function defaultSettings(nowIso: string, timezone?: string): Settings {
  return {
    id: 'settings',
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    businessName: DEFAULT_BUSINESS_NAME,
    groomerName: '',
    phone: '',
    email: '',
    address: { street: '', city: '', state: '', zip: '' },
    timezone:
      timezone ??
      (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
    defaultRebookWeeks: 6,
    sizeBands: { smallMax: 20, mediumMax: 50, largeMax: 90 },
    coatTypes: [
      { id: 'short', name: 'Short / smooth', percent: 0 },
      { id: 'double', name: 'Double coat', percent: 15 },
      { id: 'curly', name: 'Curly / doodle', percent: 20 },
      { id: 'long', name: 'Long / silky', percent: 10 },
      { id: 'wire', name: 'Wire', percent: 10 },
    ],
    mattingSurcharges: {
      light_matting: { mode: 'flat', value: 1000 },
      moderate_matting: { mode: 'flat', value: 2500 },
      severe_matting: { mode: 'percent', value: 50 },
    },
    roundTo: 1,
    vaccineAlertDays: 30,
    reminderTemplates: { ...DEFAULT_TEMPLATES },
    ackTemplates: { ...DEFAULT_ACK_TEMPLATES },
    receiptFooter: 'Thank you for trusting us with your pet!',
    policiesText: DEFAULT_POLICIES,
    lastBackupAt: null,
    theme: 'system',
    defaultAppointmentMinutes: 90,
    persistRequested: false,
  };
}

export interface ServiceSeed {
  name: string;
  category: 'base' | 'addon';
  priceBySize: { small: number; medium: number; large: number; xl: number } | null;
  flatPrice: number | null;
  durationMinutes: number;
}

/** Starter price list (cents). Groomers edit these in Services & pricing. */
export const DEFAULT_SERVICES: ServiceSeed[] = [
  { name: 'Full groom', category: 'base', priceBySize: { small: 6500, medium: 8000, large: 9500, xl: 12000 }, flatPrice: null, durationMinutes: 90 },
  { name: 'Bath & tidy', category: 'base', priceBySize: { small: 4500, medium: 5500, large: 6500, xl: 8000 }, flatPrice: null, durationMinutes: 60 },
  { name: 'Puppy intro', category: 'base', priceBySize: null, flatPrice: 4000, durationMinutes: 45 },
  { name: 'Nail trim', category: 'addon', priceBySize: null, flatPrice: 1500, durationMinutes: 10 },
  { name: 'Teeth brushing', category: 'addon', priceBySize: null, flatPrice: 1000, durationMinutes: 10 },
  { name: 'De-shed treatment', category: 'addon', priceBySize: { small: 1500, medium: 2000, large: 3000, xl: 4000 }, flatPrice: null, durationMinutes: 20 },
  { name: 'Flea & tick bath', category: 'addon', priceBySize: null, flatPrice: 1500, durationMinutes: 10 },
  { name: 'Ear cleaning', category: 'addon', priceBySize: null, flatPrice: 800, durationMinutes: 5 },
];
