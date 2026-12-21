// Generates PNG app icons (no native deps): teal rounded square with a white paw print.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, maskable) {
  const teal = [0x1f, 0x7a, 0x74];
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const s = size / 64;
  const pad = maskable ? 0.18 : 0; // maskable: keep paw inside safe zone
  const inner = (v) => (v - 32) * (1 - pad * 1.2) + 32;
  const ellipses = [[32, 40, 11, 9], [18, 27, 5, 6.5], [46, 27, 5, 6.5], [25.5, 17.5, 4.5, 6], [38.5, 17.5, 4.5, 6]]
    .map(([x, y, rx, ry]) => [inner(x), inner(y), rx * (1 - pad * 1.2), ry * (1 - pad * 1.2)]);
  const r = maskable ? 0 : 14;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / s, v = (y + 0.5) / s;
      let inside = true;
      if (r) {
        const cx = Math.min(Math.max(u, r), 64 - r), cy = Math.min(Math.max(v, r), 64 - r);
        inside = (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
      }
      let col = teal, a = inside ? 255 : 0;
      for (const [ex, ey, rx, ry] of ellipses) {
        if (((u - ex) / rx) ** 2 + ((v - ey) / ry) ** 2 <= 1) { col = [255, 255, 255]; }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, false));
writeFileSync('public/icons/icon-512.png', png(512, false));
writeFileSync('public/icons/icon-maskable-512.png', png(512, true));
writeFileSync('public/icons/apple-touch-icon.png', png(180, true));
console.log('icons written');
