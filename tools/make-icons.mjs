/**
 * Draws the app icon and writes it at every size the phone asks for.
 * A development tool with no dependencies: run `npm run icons` after changing
 * the drawing, and commit the files it writes to icons/.
 *
 * The drawing is original: a barbell seen from the front, in white on the
 * app's green.
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));
const GRID = 512;

/* The white pieces on a 512 grid: [x, y, width, height, corner radius]. */
const PIECES = [
  [64, 244, 384, 24, 12], // bar
  [92, 196, 32, 120, 12], // small plate, left
  [132, 156, 44, 200, 14], // large plate, left
  [336, 156, 44, 200, 14], // large plate, right
  [388, 196, 32, 120, 12], // small plate, right
];
const TOP = [0x12, 0x96, 0x6a];
const BOTTOM = [0x08, 0x65, 0x44];
const hex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

function inside(x, y, [left, top, width, height, radius]) {
  if (x < left || x > left + width || y < top || y > top + height) return false;
  const cx = Math.min(Math.max(x, left + radius), left + width - radius);
  const cy = Math.min(Math.max(y, top + radius), top + height - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

/**
 * corner: radius of the background's corners on the 512 grid (0 fills the square)
 * scale: size of the barbell relative to the drawing
 */
function draw(size, { corner = 0, scale = 1 } = {}) {
  const samples = 4;
  const pixels = Buffer.alloc(size * size * 4);
  const background = [0, 0, GRID, GRID, corner];
  for (let row = 0; row < size; row++) {
    const mix = row / (size - 1);
    const base = TOP.map((c, k) => c + (BOTTOM[k] - c) * mix);
    for (let col = 0; col < size; col++) {
      let covered = 0;
      let white = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = ((col + (sx + 0.5) / samples) / size) * GRID;
          const y = ((row + (sy + 0.5) / samples) / size) * GRID;
          if (corner && !inside(x, y, background)) continue;
          covered++;
          const gx = (x - GRID / 2) / scale + GRID / 2;
          const gy = (y - GRID / 2) / scale + GRID / 2;
          if (PIECES.some((piece) => inside(gx, gy, piece))) white++;
        }
      }
      const at = (row * size + col) * 4;
      const share = covered ? white / covered : 0;
      for (let k = 0; k < 3; k++) pixels[at + k] = Math.round(base[k] * (1 - share) + 255 * share);
      pixels[at + 3] = Math.round((covered / (samples * samples)) * 255);
    }
  }
  return pixels;
}

/* ---- PNG ---- */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let row = 0; row < size; row++) pixels.copy(raw, row * (stride + 1) + 1, row * stride, (row + 1) * stride);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function svg(corner) {
  const rects = PIECES.map(([x, y, w, h, r]) => `    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}">
  <title>Workout Tracker</title>
  <defs>
    <linearGradient id="green" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(TOP)}"/>
      <stop offset="1" stop-color="${hex(BOTTOM)}"/>
    </linearGradient>
  </defs>
  <rect width="${GRID}" height="${GRID}" rx="${corner}" fill="url(#green)"/>
  <g fill="#ffffff">
${rects}
  </g>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
const files = [
  // iOS rounds the corners itself, so the Home Screen icon fills the square.
  ['apple-touch-icon.png', 180, {}],
  ['icon-192.png', 192, { corner: 112 }],
  ['icon-512.png', 512, { corner: 112 }],
  // Maskable icons may be cropped to a circle; the barbell stays well inside it.
  ['icon-maskable-512.png', 512, { scale: 0.88 }],
];
for (const [name, size, options] of files) {
  writeFileSync(OUT + name, png(size, draw(size, options)));
  console.log(`icons/${name}  ${size} x ${size}`);
}
writeFileSync(OUT + 'icon.svg', svg(112), 'utf8');
console.log('icons/icon.svg');
