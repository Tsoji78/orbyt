// Generates placeholder brand PNGs (an "O" ring with an orbiting dot) with no dependencies.
// Usage: node scripts/generate-placeholder-assets.mjs
// TODO(brand): replace with real artwork; keep the same file names/sizes.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'assets', 'images');
mkdirSync(out, { recursive: true });

const BRAND = [0x6d, 0x28, 0xd9]; // keep in sync with palette.brand[700] in src/theme/tokens.ts
const WHITE = [255, 255, 255];

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const SS = 4; // 4x4 supersampling for anti-aliased edges
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [pr, pg, pb, pa] = pixel(
            (x + (sx + 0.5) / SS) / size,
            (y + (sy + 0.5) / SS) / size,
          );
          r += pr * pa;
          g += pg * pa;
          b += pb * pa;
          a += pa;
        }
      }
      const i = row + 1 + x * 4;
      const n = SS * SS;
      raw[i] = a ? Math.round(r / a) : 0;
      raw[i + 1] = a ? Math.round(g / a) : 0;
      raw[i + 2] = a ? Math.round(b / a) : 0;
      raw[i + 3] = Math.round((a / n) * 255);
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The mark, in unit coordinates centred at (0.5, 0.5); `scale` shrinks it into a safe zone. */
function inMark(u, v, scale) {
  const x = (u - 0.5) / scale;
  const y = (v - 0.5) / scale;
  const d = Math.hypot(x, y);
  const ring = d >= 0.25 && d <= 0.36; // the "O"
  const angle = -Math.PI / 4; // satellite at 1:30
  const dot = Math.hypot(x - 0.42 * Math.cos(angle), y - 0.42 * Math.sin(angle)) <= 0.065;
  return ring || dot;
}

const opaque = (fg, bg, scale) => (u, v) => [...(inMark(u, v, scale) ? fg : bg), 1];
const transparent = (fg, scale) => (u, v) => (inMark(u, v, scale) ? [...fg, 1] : [0, 0, 0, 0]);

const assets = [
  // iOS/default icon: opaque square, no transparency
  ['icon.png', 1024, opaque(WHITE, BRAND, 1)],
  // Splash: transparent, sits on the purple backgroundColor from app.config.ts
  ['splash-icon.png', 1024, transparent(WHITE, 1)],
  // Android adaptive icon: keep the mark inside the ~66% safe zone
  ['android-icon-foreground.png', 1024, transparent(WHITE, 0.62)],
  ['android-icon-monochrome.png', 1024, transparent(WHITE, 0.62)],
  ['favicon.png', 48, opaque(WHITE, BRAND, 1)],
];

for (const [name, size, pixel] of assets) {
  writeFileSync(join(out, name), png(size, pixel));
  console.log(`wrote assets/images/${name} (${size}x${size})`);
}
