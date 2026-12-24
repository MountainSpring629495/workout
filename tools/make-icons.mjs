/**
 * Draws the app icon and writes it at every size the phone asks for.
 *
 *   npm run icons                              the option named in CHOSEN below
 *   node tools/make-icons.mjs sunrise          another option (change CHOSEN to keep it)
 *   node tools/make-icons.mjs --all <folder>   every option as an SVG, to compare them
 *
 * Commit the files it writes to icons/. The phone takes the Home Screen icon
 * when the app is added to the Home Screen, so a new icon shows only after
 * the app is removed and added again. Removing it removes its data: export a
 * backup first and restore it afterwards.
 *
 * The drawings are original. Each is a glyph of frosted glass (lit along its
 * top edges, shaded along its lower ones, with a soft shadow of the colour
 * behind it) over a tile with a light falling from the top left.
 *
 * Turning a drawing into pixels is left to a browser: the same one the
 * browser tests use, already on the computer (see tests/ui/browser.mjs).
 * A development tool; nothing here is used by the app.
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));

/** The option the app ships with. */
const CHOSEN = 'emerald';

const GRID = 1024;
const rect = (x, y, w, h, r, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${extra}/>`;

/* ---- glyphs, each drawn around the centre of the 1024 grid ---- */

/* A barbell seen from the front: the bar, and two plates on each side. */
const barbell = {
  shapes: [
    rect(142, 484, 740, 56, 28),
    rect(200, 392, 66, 240, 28),
    rect(282, 316, 92, 392, 34),
    rect(650, 316, 92, 392, 34),
    rect(758, 392, 66, 240, 28),
  ].join(''),
};

/* A weight plate seen face on, with the three grips cut through it. */
const grip = (turn) => `<rect x="428" y="262" width="168" height="78" rx="39" transform="rotate(${turn} 512 512)"/>`;
const plate = {
  defs: `<mask id="cut"><rect width="${GRID}" height="${GRID}" fill="#FFFFFF"/><g fill="#000000"><circle cx="512" cy="512" r="58"/>${grip(0)}${grip(120)}${grip(240)}</g></mask>`,
  shapes: '<g mask="url(#cut)"><circle cx="512" cy="512" r="310"/></g>',
};

/* A weight stack with its pin: the plates that are lifted, and those left behind. */
const stack = {
  defs: `<mask id="pin"><rect width="${GRID}" height="${GRID}" fill="#FFFFFF"/><circle cx="512" cy="504" r="25" fill="#000000"/></mask>`,
  shapes: [
    rect(258, 248, 508, 88, 32),
    rect(258, 354, 508, 88, 32),
    `<g mask="url(#pin)">${rect(258, 460, 508, 88, 32)}</g>`,
    `<g opacity="0.5">${rect(258, 566, 508, 88, 32)}${rect(258, 672, 508, 88, 32)}</g>`,
  ].join(''),
};

/* Three bars, each taller than the last: the next weight worked out. */
const ascent = {
  shapes: [
    rect(262, 556, 140, 212, 46),
    rect(442, 424, 140, 344, 46),
    rect(622, 280, 140, 488, 46),
  ].join(''),
};

/* A dumbbell, tilted. */
const dumbbell = {
  shapes: `<g transform="rotate(-38 512 512)">${[
    rect(356, 480, 312, 64, 32),
    rect(216, 428, 66, 168, 30),
    rect(296, 376, 90, 272, 34),
    rect(638, 376, 90, 272, 34),
    rect(742, 428, 66, 168, 30),
  ].join('')}</g>`,
};

/* A set ticked off: a ring, and the tick inside it. */
const tick = {
  shapes: [
    '<path fill-rule="evenodd" d="M512 198a314 314 0 1 0 0 628a314 314 0 1 0 0-628zm0 84a230 230 0 1 1 0 460a230 230 0 1 1 0-460z"/>',
    `<g transform="rotate(45 512 540)">${rect(448, 594, 156, 64, 32)}${rect(540, 388, 64, 270, 32)}</g>`,
  ].join(''),
};

/*
 * The options. bg: the tile, top left to bottom right. ink: the glyph, top to
 * bottom. lit: its top edges. dark: its lower edges and its shadow.
 */
const OPTIONS = {
  emerald: { no: 1, glyph: barbell, scale: 0.9, bg: ['#5DF0B1', '#12A569', '#05543A'], ink: ['#FFFFFF', '#D5F5E6'], lit: '#FFFFFF', dark: '#03301F' },
  midnight: { no: 2, glyph: barbell, scale: 0.9, bg: ['#434B56', '#16191E', '#040506'], ink: ['#A9FBD9', '#25C582'], lit: '#F0FFF8', dark: '#000000', glow: 0.2 },
  frost: { no: 3, glyph: barbell, scale: 0.9, bg: ['#FFFFFF', '#EEF2F5', '#C7D2DB'], ink: ['#43E09B', '#087A4D'], lit: '#D4FFEC', dark: '#064D32', glow: 0.9, shade: 0.1, shadow: 0.32 },
  plate: { no: 4, glyph: plate, scale: 0.92, bg: ['#6BE6F2', '#1698BB', '#093F6E'], ink: ['#FFFFFF', '#D3EEF6'], lit: '#FFFFFF', dark: '#052B45' },
  stack: { no: 5, glyph: stack, scale: 0.94, bg: ['#98A6FF', '#4D55DC', '#1E2578'], ink: ['#FFFFFF', '#DCDFFA'], lit: '#FFFFFF', dark: '#11154D' },
  ascent: { no: 6, glyph: ascent, scale: 0.94, bg: ['#D8FA63', '#56C233', '#167029'], ink: ['#FFFFFF', '#DFF5D6'], lit: '#FFFFFF', dark: '#0E4A1B' },
  sunrise: { no: 7, glyph: dumbbell, scale: 0.96, bg: ['#FFD166', '#FF7B3C', '#D92A5C'], ink: ['#FFFFFF', '#FFE6DA'], lit: '#FFFFFF', dark: '#7A1230' },
  tick: { no: 8, glyph: tick, scale: 0.9, bg: ['#93F5DC', '#14B79A', '#075B5E'], ink: ['#FFFFFF', '#D4F4EC'], lit: '#FFFFFF', dark: '#04393B' },
};

/**
 * One option as an SVG.
 * corner: radius of the tile's corners on the 1024 grid (0 fills the square)
 * shrink: the glyph's size relative to the drawing
 * sized: give the drawing a size in pixels, which a browser needs to draw it at one
 */
function drawing(name, { corner = 0, shrink = 1, sized = false } = {}) {
  const { glyph, scale, bg, ink, lit, dark, glow = 0.44, shade = 0.26, shadow = 0.5 } = OPTIONS[name];
  const place = `transform="translate(512 512) scale(${(scale * shrink).toFixed(3)}) translate(-512 -512)"`;
  const title = name[0].toUpperCase() + name.slice(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}"${sized ? ` width="${GRID}" height="${GRID}"` : ''}>
  <title>Workout Tracker: ${title}</title>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bg[0]}"/>
      <stop offset="0.5" stop-color="${bg[1]}"/>
      <stop offset="1" stop-color="${bg[2]}"/>
    </linearGradient>
    <radialGradient id="light" cx="0.22" cy="0.12" r="0.95">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="${glow}"/>
      <stop offset="0.62" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.48" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="${shade}"/>
    </linearGradient>
    <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="220" x2="0" y2="810">
      <stop offset="0" stop-color="${ink[0]}"/>
      <stop offset="1" stop-color="${ink[1]}"/>
    </linearGradient>
    <filter id="far" x="-30%" y="-30%" width="160%" height="175%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
    <filter id="near" x="-30%" y="-30%" width="160%" height="170%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <filter id="glass" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feOffset in="SourceAlpha" dy="8" result="lower"/>
      <feComposite in="SourceAlpha" in2="lower" operator="out" result="top"/>
      <feGaussianBlur in="top" stdDeviation="1.8" result="topSoft"/>
      <feFlood flood-color="${lit}" flood-opacity="0.95" result="litColour"/>
      <feComposite in="litColour" in2="topSoft" operator="in" result="litEdge"/>
      <feOffset in="SourceAlpha" dy="-12" result="higher"/>
      <feComposite in="SourceAlpha" in2="higher" operator="out" result="bottom"/>
      <feGaussianBlur in="bottom" stdDeviation="5" result="bottomSoft"/>
      <feFlood flood-color="${dark}" flood-opacity="0.3" result="darkColour"/>
      <feComposite in="darkColour" in2="bottomSoft" operator="in" result="darkEdge"/>
      <feMerge result="lit">
        <feMergeNode in="SourceGraphic"/>
        <feMergeNode in="darkEdge"/>
        <feMergeNode in="litEdge"/>
      </feMerge>
      <feComposite in="lit" in2="SourceAlpha" operator="in"/>
    </filter>
    <clipPath id="tile"><rect width="${GRID}" height="${GRID}" rx="${corner}"/></clipPath>
    ${glyph.defs || ''}
  </defs>
  <g clip-path="url(#tile)">
    <rect width="${GRID}" height="${GRID}" fill="url(#bg)"/>
    <rect width="${GRID}" height="${GRID}" fill="url(#light)"/>
    <rect width="${GRID}" height="${GRID}" fill="url(#shade)"/>
    <g ${place}>
      <g transform="translate(0 34)" fill="${dark}" opacity="${shadow}" filter="url(#far)">${glyph.shapes}</g>
      <g transform="translate(0 9)" fill="${dark}" opacity="${(shadow * 0.6).toFixed(2)}" filter="url(#near)">${glyph.shapes}</g>
      <g fill="url(#ink)" opacity="0.97" filter="url(#glass)">${glyph.shapes}</g>
    </g>
  </g>
</svg>
`;
}

/* ---- PNG: 8-bit RGBA with unfiltered rows, which the packaging test reads directly ---- */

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

/** Have the browser draw an SVG at `size` pixels square, and hand back its pixels. */
async function pixelsOf(page, source, size) {
  const encoded = await page.evaluate(async (svg, n) => {
    const image = new Image();
    image.src = `data:image/svg+xml;base64,${btoa(svg)}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = n;
    canvas.height = n;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, n, n);
    const { data } = context.getImageData(0, 0, n, n);
    let text = '';
    for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
    return btoa(text);
  }, source, size);
  const pixels = Buffer.from(encoded, 'base64');
  if (pixels.length !== size * size * 4) throw new Error(`The browser returned ${pixels.length} bytes for a ${size} by ${size} picture`);
  return pixels;
}

/* ---- run ---- */

const args = process.argv.slice(2);

if (args[0] === '--all') {
  const folder = args[1];
  if (!folder) throw new Error('Name a folder to write the options to: node tools/make-icons.mjs --all <folder>');
  mkdirSync(folder, { recursive: true });
  for (const [name, option] of Object.entries(OPTIONS)) {
    writeFileSync(join(folder, `${option.no}-${name}.svg`), drawing(name), 'utf8');
    console.log(`${option.no}-${name}.svg`);
  }
} else {
  const name = (args[0] || CHOSEN).toLowerCase();
  if (!OPTIONS[name]) throw new Error(`There is no icon called "${name}". The options are: ${Object.keys(OPTIONS).join(', ')}.`);

  const { launch } = await import('../tests/ui/browser.mjs');
  const browser = await launch();
  try {
    mkdirSync(OUT, { recursive: true });
    const ROUND = 230; // of 1024, as the corners of a Home Screen icon
    const files = [
      // iOS rounds the corners itself, so the Home Screen icon fills the square.
      ['apple-touch-icon.png', 180, {}],
      ['icon-192.png', 192, { corner: ROUND }],
      ['icon-512.png', 512, { corner: ROUND }],
      // Maskable icons may be cropped to a circle; the glyph stays well inside it.
      ['icon-maskable-512.png', 512, { shrink: 0.88 }],
    ];
    for (const [file, size, options] of files) {
      writeFileSync(OUT + file, png(size, await pixelsOf(browser.page, drawing(name, { ...options, sized: true }), size)));
      console.log(`icons/${file}  ${size} x ${size}`);
    }
    writeFileSync(`${OUT}icon.svg`, drawing(name, { corner: ROUND }), 'utf8');
    console.log(`icons/icon.svg  (${name}, drawn by ${browser.engine})`);
  } finally {
    await browser.close();
  }
}
