import { z } from 'zod';

/**
 * Data schema for GroomBook.
 *
 * DB_VERSION is the Dexie schema version AND the backup `schemaVersion`.
 * To add version 2: bump DB_VERSION, add an entry to `DEXIE_STORES` history in db.ts
 * with the new indexes and an `upgrade()` function in migrations.ts, and teach
 * `migrateBackup()` (domain/backup.ts) to upgrade v1 backup files.
 *
 * Money is always stored as integer USD cents.
 * Date-only fields (birthDate, dateGiven, expiresOn, snoozedUntil) are "YYYY-MM-DD" local dates.
 * Timestamps (createdAt, updatedAt, deletedAt, start, paidAt, signedAt) are ISO strings.
 */
export const DB_VERSION = 1;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
const timestamp = z.string().min(10);

export const baseRecord = z.object({
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
});
export type BaseRecord = z.infer<typeof baseRecord>;

export const addressSchema = z.object({
  street: z.string().default(''),
  city: z.string().default(''),
  state: z.string().default(''),
  zip: z.string().default(''),
});
export type Address = z.infer<typeof addressSchema>;

export const PREFERRED_CONTACT = ['text', 'call', 'email'] as const;
export const ownerSchema = baseRecord.extend({
  firstName: z.string().min(1),
  lastName: z.string().default(''),
  phone: z.string().default(''), // digits only
  email: z.string().default(''),
  address: addressSchema,
  emergencyContactName: z.string().default(''),
  emergencyContactPhone: z.string().default(''),
  preferredContact: z.enum(PREFERRED_CONTACT),
  notes: z.string().default(''),
  noShowCount: z.number().int().min(0),
});
export type Owner = z.infer<typeof ownerSchema>;

export const SPECIES = ['dog', 'cat'] as const;
export const SEXES = ['male', 'female', 'unknown'] as const;
export const BEHAVIOR_FLAGS = ['bites', 'nervous', 'senior', 'muzzle', 'no-dryer', 'good'] as const;
export type BehaviorFlag = (typeof BEHAVIOR_FLAGS)[number];

export const petSchema = baseRecord.extend({
  ownerId: z.string().min(1),
  name: z.string().min(1),
  species: z.enum(SPECIES),
  breed: z.string().default(''),
  sex: z.enum(SEXES),
  spayedNeutered: z.boolean(),
  birthDate: isoDate.nullable(),
  ageYears: z.number().min(0).nullable(),
  weightLb: z.number().min(0).nullable(),
  coatTypeId: z.string().default(''),
  color: z.string().default(''),
  microchip: z.string().default(''),
  vetName: z.string().default(''),
  vetPhone: z.string().default(''),
  allergies: z.string().default(''),
  healthNotes: z.string().default(''),
  medications: z.string().default(''),
  behaviorFlags: z.array(z.enum(BEHAVIOR_FLAGS)),
  behaviorNotes: z.string().default(''),
  rebookIntervalWeeks: z.number().int().min(1).max(52),
  photoId: z.string().nullable(),
  active: z.boolean(),
  snoozedUntil: isoDate.nullable(),
});
export type Pet = z.infer<typeof petSchema>;

export const VACCINE_TYPES = ['rabies', 'distemper', 'parvo', 'bordetella', 'other'] as const;
export type VaccineType = (typeof VACCINE_TYPES)[number];
export const vaccineSchema = baseRecord.extend({
  petId: z.string().min(1),
  type: z.enum(VACCINE_TYPES),
  dateGiven: isoDate.nullable(),
  expiresOn: isoDate,
  certificatePhotoId: z.string().nullable(),
  notes: z.string().default(''),
});
export type Vaccine = z.infer<typeof vaccineSchema>;

export const SIZE_BANDS = ['small', 'medium', 'large', 'xl'] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];
export const priceBySizeSchema = z.object({
  small: z.number().int().min(0),
  medium: z.number().int().min(0),
  large: z.number().int().min(0),
  xl: z.number().int().min(0),
});
export type PriceBySize = z.infer<typeof priceBySizeSchema>;

export const SERVICE_CATEGORIES = ['base', 'addon'] as const;
export const serviceSchema = baseRecord.extend({
  name: z.string().min(1),
  category: z.enum(SERVICE_CATEGORIES),
  /** Either priceBySize (cents) or flatPrice (cents) is used; priceBySize wins when set. */
  priceBySize: priceBySizeSchema.nullable(),
  flatPrice: z.number().int().min(0).nullable(),
  durationMinutes: z.number().int().min(0),
  active: z.boolean(),
});
export type Service = z.infer<typeof serviceSchema>;

export const APPOINTMENT_STATUSES = [
  'booked',
  'checked_in',
  'completed',
  'no_show',
  'cancelled',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const coatConditionSchema = z.enum([
  'good',
  'light_matting',
  'moderate_matting',
  'severe_matting',
]);
export type CoatCondition = z.infer<typeof coatConditionSchema>;
export const COAT_CONDITIONS = coatConditionSchema.options;

/** Per-pet planned services and calculator choices inside an appointment. */
export const plannedPetSchema = z.object({
  petId: z.string(),
  baseServiceId: z.string().nullable(),
  addonIds: z.array(z.string()),
  coatCondition: coatConditionSchema,
});
export type PlannedPet = z.infer<typeof plannedPetSchema>;

export const appointmentSchema = baseRecord.extend({
  petIds: z.array(z.string()).min(1),
  ownerId: z.string().min(1),
  start: timestamp,
  durationMinutes: z.number().int().min(5),
  status: z.enum(APPOINTMENT_STATUSES),
  /** Flat list of all planned service ids (for reports/search). */
  plannedServiceIds: z.array(z.string()),
  /** Per-pet detail of planned services; drives the price estimate. */
  plannedPets: z.array(plannedPetSchema),
  notes: z.string().default(''),
  isMobile: z.boolean(),
  address: addressSchema.nullable(),
  reminderSentAt: timestamp.nullable(),
});
export type Appointment = z.infer<typeof appointmentSchema>;

export const groomNoteSchema = baseRecord.extend({
  appointmentId: z.string().min(1),
  petId: z.string().min(1),
  style: z.string().default(''),
  bladeOrComb: z.string().default(''),
  coatCondition: coatConditionSchema,
  behaviorDuringGroom: z.string().default(''),
  timeTakenMinutes: z.number().int().min(0).nullable(),
  beforePhotoIds: z.array(z.string()),
  afterPhotoIds: z.array(z.string()),
  notes: z.string().default(''),
});
export type GroomNote = z.infer<typeof groomNoteSchema>;

export const ACK_KINDS = ['matting', 'behavior', 'health', 'general'] as const;
export type AckKind = (typeof ACK_KINDS)[number];
export const acknowledgmentSchema = baseRecord.extend({
  appointmentId: z.string().min(1),
  petId: z.string().min(1),
  kind: z.enum(ACK_KINDS),
  text: z.string().min(1),
  ownerName: z.string().min(1),
  signaturePngId: z.string().min(1),
  photoIds: z.array(z.string()),
  signedAt: timestamp,
});
export type Acknowledgment = z.infer<typeof acknowledgmentSchema>;

export const PAYMENT_METHODS = ['cash', 'card', 'venmo', 'zelle', 'check', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const paymentLineSchema = z.object({
  serviceName: z.string(),
  petName: z.string(),
  amount: z.number().int(), // cents
});
export type PaymentLine = z.infer<typeof paymentLineSchema>;
export const paymentSchema = baseRecord.extend({
  appointmentId: z.string().min(1),
  lines: z.array(paymentLineSchema),
  discount: z.number().int().min(0),
  tip: z.number().int().min(0),
  total: z.number().int().min(0),
  method: z.enum(PAYMENT_METHODS),
  paidAt: timestamp,
  note: z.string().default(''),
});
export type Payment = z.infer<typeof paymentSchema>;

/** Photo record. In the DB `blob` is a Blob; in backups it is base64 in `data`. */
export const photoMetaSchema = baseRecord.extend({
  mime: z.string().min(1),
  width: z.number().int().min(0),
  height: z.number().int().min(0),
  bytes: z.number().int().min(0),
});
export type PhotoMeta = z.infer<typeof photoMetaSchema>;
export type Photo = PhotoMeta & { blob: Blob };
export const photoBackupSchema = photoMetaSchema.extend({
  data: z.string().min(1), // base64 (no data: prefix)
});
export type PhotoBackup = z.infer<typeof photoBackupSchema>;

export const coatTypeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  percent: z.number(), // e.g. 15 means +15 %
});
export type CoatType = z.infer<typeof coatTypeSchema>;

export const surchargeSchema = z.object({
  mode: z.enum(['flat', 'percent']),
  value: z.number().min(0), // cents when flat, percent when percent
});
export type Surcharge = z.infer<typeof surchargeSchema>;

export const reminderTemplatesSchema = z.object({
  rebook: z.string(),
  appointment: z.string(),
  vaccine: z.string(),
});
export type ReminderTemplates = z.infer<typeof reminderTemplatesSchema>;

export const ackTemplatesSchema = z.object({
  matting: z.string(),
  behavior: z.string(),
  health: z.string(),
  general: z.string(),
});

export const settingsSchema = z.object({
  id: z.literal('settings'),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
  businessName: z.string(),
  groomerName: z.string(),
  phone: z.string(),
  email: z.string(),
  address: addressSchema,
  timezone: z.string(),
  defaultRebookWeeks: z.number().int().min(1).max(52),
  /** Upper bounds (exclusive) in lb: small < smallMax <= medium < mediumMax <= large < largeMax <= xl */
  sizeBands: z.object({
    smallMax: z.number().positive(),
    mediumMax: z.number().positive(),
    largeMax: z.number().positive(),
  }),
  coatTypes: z.array(coatTypeSchema),
  mattingSurcharges: z.object({
    light_matting: surchargeSchema,
    moderate_matting: surchargeSchema,
    severe_matting: surchargeSchema,
  }),
  roundTo: z.union([z.literal(0), z.literal(1), z.literal(5)]),
  vaccineAlertDays: z.number().int().min(0).max(365),
  reminderTemplates: reminderTemplatesSchema,
  ackTemplates: ackTemplatesSchema,
  receiptFooter: z.string(),
  policiesText: z.string(),
  lastBackupAt: timestamp.nullable(),
  theme: z.enum(['light', 'dark', 'system']),
  defaultAppointmentMinutes: z.number().int().min(5),
  persistRequested: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

export type TableName =
  | 'owners'
  | 'pets'
  | 'vaccines'
  | 'services'
  | 'appointments'
  | 'groomNotes'
  | 'acknowledgments'
  | 'payments'
  | 'photos'
  | 'settings';

/** Tables whose rows are plain JSON (everything except photos). */
export const JSON_TABLES = [
  'owners',
  'pets',
  'vaccines',
  'services',
  'appointments',
  'groomNotes',
  'acknowledgments',
  'payments',
  'settings',
] as const;
export type JsonTableName = (typeof JSON_TABLES)[number];

export const tableSchemas = {
  owners: ownerSchema,
  pets: petSchema,
  vaccines: vaccineSchema,
  services: serviceSchema,
  appointments: appointmentSchema,
  groomNotes: groomNoteSchema,
  acknowledgments: acknowledgmentSchema,
  payments: paymentSchema,
  settings: settingsSchema,
} as const;

/** Soft-deletable user-facing tables shown on "Recently deleted". */
export const SOFT_DELETE_TABLES = [
  'owners',
  'pets',
  'vaccines',
  'services',
  'appointments',
  'payments',
] as const;
export type SoftDeleteTable = (typeof SOFT_DELETE_TABLES)[number];
