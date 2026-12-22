import Dexie, { type Table } from 'dexie';
import { APP_SLUG } from '@/config';
import { applySchemaHistory } from './migrations';
import { isDemoMode } from '@/license/demo';
import type {
  Acknowledgment,
  Appointment,
  GroomNote,
  Owner,
  Payment,
  Pet,
  Photo,
  Service,
  Settings,
  Vaccine,
} from './schema';

export class GroomBookDB extends Dexie {
  owners!: Table<Owner, string>;
  pets!: Table<Pet, string>;
  vaccines!: Table<Vaccine, string>;
  services!: Table<Service, string>;
  appointments!: Table<Appointment, string>;
  groomNotes!: Table<GroomNote, string>;
  acknowledgments!: Table<Acknowledgment, string>;
  payments!: Table<Payment, string>;
  photos!: Table<Photo, string>;
  settings!: Table<Settings, string>;

  constructor(name = APP_SLUG) {
    super(name);
    applySchemaHistory(this);
  }
}

// Demo mode gets its own database, so real records are never touched.
export const db = new GroomBookDB(isDemoMode() ? `${APP_SLUG}-demo` : APP_SLUG);

export const ALL_TABLES = [
  'owners',
  'pets',
  'vaccines',
  'services',
  'appointments',
  'groomNotes',
  'acknowledgments',
  'payments',
  'photos',
  'settings',
] as const;
