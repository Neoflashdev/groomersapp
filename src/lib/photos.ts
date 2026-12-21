import { db } from '@/db/db';
import { nowIso, uuid } from '@/db/repo';
import type { Photo } from '@/db/schema';

export const MAX_PHOTO_SIDE = 1280;
export const JPEG_QUALITY = 0.8;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This file could not be opened as an image.'));
    };
    img.src = url;
  });
}

export function fitWithin(w: number, h: number, max = MAX_PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/**
 * Compress an image in the browser: longest side 1280 px, JPEG quality 0.8.
 * Re-encoding through a canvas drops all EXIF metadata (GPS, camera info).
 * Browsers apply EXIF orientation when decoding (image-orientation: from-image),
 * so the saved pixels are upright.
 */
export async function compressImage(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImage(file);
  const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not available on this device.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not compress image.'))), 'image/jpeg', JPEG_QUALITY),
  );
  return { blob, width, height };
}

export async function savePhotoBlob(blob: Blob, width: number, height: number, mime = blob.type || 'image/jpeg'): Promise<string> {
  const t = nowIso();
  const photo: Photo = { id: uuid(), createdAt: t, updatedAt: t, deletedAt: null, mime, width, height, bytes: blob.size, blob };
  await db.photos.add(photo);
  return photo.id;
}

/** Compress and store an image file. Returns the new photo id. */
export async function savePhotoFile(file: Blob): Promise<string> {
  const { blob, width, height } = await compressImage(file);
  return savePhotoBlob(blob, width, height, 'image/jpeg');
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const [head, data] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  return base64ToBlob(data, mime);
}
