import { db } from '@/db/db';
import { createRecord, deleteAllData, deleteOwner, ensureInitialized, getSettings, purgeDeleted, restore, setAppointmentStatus, softDelete } from '@/db/repo';
import type { Appointment, Owner, Pet } from '@/db/schema';
import { emptyOwner, emptyPet } from '@/db/repo';
import { DB_VERSION } from '@/db/schema';

beforeEach(async () => {
  await deleteAllData();
});

describe('db layer', () => {
  it('opens at the current schema version', async () => {
    await db.open();
    expect(db.verno).toBe(DB_VERSION);
  });
  it('initializes settings and starter services once', async () => {
    await ensureInitialized();
    await ensureInitialized();
    expect((await getSettings()).defaultRebookWeeks).toBe(6);
    expect(await db.services.count()).toBe(8);
  });
  it('keeps noShowCount consistent with status changes', async () => {
    const o = await createRecord<Owner>('owners', { ...emptyOwner(), firstName: 'A', phone: '5551234567' });
    const p = await createRecord<Pet>('pets', emptyPet(o.id, 6) as Omit<Pet, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { name: string });
    const a = await createRecord<Appointment>('appointments', { petIds: [p.id], ownerId: o.id, start: new Date().toISOString(), durationMinutes: 60, status: 'booked', plannedServiceIds: [], plannedPets: [], notes: '', isMobile: false, address: null, reminderSentAt: null });
    await setAppointmentStatus(a.id, 'no_show');
    expect((await db.owners.get(o.id))!.noShowCount).toBe(1);
    await setAppointmentStatus(a.id, 'no_show');
    expect((await db.owners.get(o.id))!.noShowCount).toBe(1);
    await setAppointmentStatus(a.id, 'booked');
    expect((await db.owners.get(o.id))!.noShowCount).toBe(0);
    await setAppointmentStatus('missing', 'booked');
  });
  it('soft deletes, restores, cascades to pets and purges after 30 days', async () => {
    const o = await createRecord<Owner>('owners', { ...emptyOwner(), firstName: 'B' });
    const p = await createRecord<Pet>('pets', { ...emptyPet(o.id, 6), name: 'Rex' });
    await deleteOwner(o.id, true);
    expect((await db.pets.get(p.id))!.deletedAt).not.toBeNull();
    await restore('pets', p.id);
    expect((await db.pets.get(p.id))!.deletedAt).toBeNull();
    await softDelete('pets', p.id);
    expect(await purgeDeleted(30, new Date(Date.now() + 10 * 86400000))).toBe(0);
    expect(await purgeDeleted(30, new Date(Date.now() + 31 * 86400000))).toBe(2);
    expect(await db.owners.count()).toBe(0);
  });
});
