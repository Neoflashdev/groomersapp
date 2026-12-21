import { db } from '@/db/db';
import { getSettings } from '@/db/repo';
import { acknowledgmentPdf, savePdf } from '@/lib/pdf';
import { blobToBase64 } from '@/lib/photos';

async function photoDataUrl(id: string) {
  const p = await db.photos.get(id);
  if (!p) return null;
  return { url: `data:${p.mime};base64,${await blobToBase64(p.blob)}`, w: p.width, h: p.height };
}

export async function printAcknowledgment(ackId: string): Promise<string | null> {
  const ack = await db.acknowledgments.get(ackId);
  if (!ack) return null;
  const pet = await db.pets.get(ack.petId);
  const owner = pet ? await db.owners.get(pet.ownerId) : undefined;
  const settings = await getSettings();
  const sig = await photoDataUrl(ack.signaturePngId);
  const photos = (await Promise.all(ack.photoIds.map(photoDataUrl))).filter((p): p is NonNullable<typeof p> => !!p);
  return savePdf(acknowledgmentPdf({ ack, pet, owner, settings, signatureDataUrl: sig?.url ?? null, photoDataUrls: photos }));
}
