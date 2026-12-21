import type { Appointment, Pet, Vaccine } from '@/db/schema';

const T = '2026-01-01T00:00:00.000Z';
export function makePet(over: Partial<Pet> = {}): Pet {
  return {
    id: 'pet1', createdAt: T, updatedAt: T, deletedAt: null, ownerId: 'o1', name: 'Bella',
    species: 'dog', breed: 'Poodle', sex: 'female', spayedNeutered: true, birthDate: null,
    ageYears: 3, weightLb: 30, coatTypeId: 'curly', color: '', microchip: '', vetName: '',
    vetPhone: '', allergies: '', healthNotes: '', medications: '', behaviorFlags: [],
    behaviorNotes: '', rebookIntervalWeeks: 6, photoId: null, active: true, snoozedUntil: null,
    ...over,
  };
}
export function makeAppt(over: Partial<Appointment> = {}): Appointment {
  return {
    id: 'a1', createdAt: T, updatedAt: T, deletedAt: null, petIds: ['pet1'], ownerId: 'o1',
    start: '2026-01-01T10:00:00', durationMinutes: 60, status: 'completed', plannedServiceIds: [],
    plannedPets: [], notes: '', isMobile: false, address: null, reminderSentAt: null, ...over,
  };
}
export function makeVaccine(over: Partial<Vaccine> = {}): Vaccine {
  return {
    id: 'v1', createdAt: T, updatedAt: T, deletedAt: null, petId: 'pet1', type: 'rabies',
    dateGiven: null, expiresOn: '2027-01-01', certificatePhotoId: null, notes: '', ...over,
  };
}
