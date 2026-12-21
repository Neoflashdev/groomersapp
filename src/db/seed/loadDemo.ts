import { db } from '../db';
import { deleteAllData } from '../repo';
import type { Photo } from '../schema';
import { buildDemoData, type DemoPhotoPlan } from './demo';

/** Draw a simple placeholder pet picture (no external assets). */
async function renderPhoto(plan: DemoPhotoPlan): Promise<Photo | null> {
  if (typeof document === 'undefined') return null;
  const w = 640;
  const h = 480;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = plan.kind === 'before' ? '#cfc6ba' : '#e9f4f2';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = plan.color;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 30, 150, 120, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y] of [[-110, -100], [110, -100]]) {
    ctx.beginPath();
    ctx.ellipse(w / 2 + x, h / 2 + y, 50, 80, x < 0 ? -0.4 : 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#222';
  for (const x of [-50, 50]) {
    ctx.beginPath();
    ctx.arc(w / 2 + x, h / 2, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 60, 26, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(plan.label, w / 2, h - 24);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8));
  if (!blob) return null;
  const t = new Date().toISOString();
  return { id: plan.id, createdAt: t, updatedAt: t, deletedAt: null, mime: 'image/jpeg', width: w, height: h, bytes: blob.size, blob };
}

/** Replace all data with the demo data set. */
export async function loadDemoData(now = new Date()): Promise<void> {
  const d = buildDemoData(now);
  const photos = (await Promise.all(d.photoPlan.map(renderPhoto))).filter((p): p is Photo => !!p);
  const okIds = new Set(photos.map((p) => p.id));
  // Keep references consistent if a photo could not be drawn.
  const pets = d.pets.map((p) => (p.photoId && !okIds.has(p.photoId) ? { ...p, photoId: null } : p));
  const groomNotes = d.groomNotes.map((g) => ({
    ...g,
    beforePhotoIds: g.beforePhotoIds.filter((i) => okIds.has(i)),
    afterPhotoIds: g.afterPhotoIds.filter((i) => okIds.has(i)),
  }));
  await deleteAllData();
  await db.transaction('rw', db.tables, async () => {
    await db.settings.put(d.settings);
    await db.services.bulkAdd(d.services);
    await db.owners.bulkAdd(d.owners);
    await db.pets.bulkAdd(pets);
    await db.vaccines.bulkAdd(d.vaccines);
    await db.appointments.bulkAdd(d.appointments);
    await db.groomNotes.bulkAdd(groomNotes);
    await db.payments.bulkAdd(d.payments);
    await db.photos.bulkAdd(photos);
  });
}
