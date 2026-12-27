/**
 * Draws the app icon and writes it at every size the phone asks for.
 *
 *   npm run icons                              the option named in CHOSEN below
 *   node tools/make-icons.mjs black            another option (change CHOSEN to keep it)
 *   node tools/make-icons.mjs --all <folder>   every option as an SVG, to compare them
 *
 * Commit the files it writes to icons/. The phone takes the Home Screen icon
 * when the app is added to the Home Screen, so a new icon shows only after
 * the app is removed and added again. Removing it removes its data: export a
 * backup first and restore it afterwards.
 *
 * The drawings are original, and made the way the phone's own icons are: one
 * bold glyph, centred, on a tile that runs from a lighter shade at the top to
 * a deeper one at the bottom. The glyph is in layers, as panes of glass: each
 * is lit along its upper edges, a little of the tile shows through the one at
 * the back, and each casts a soft shadow in the tile's own colour.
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
const CHOSEN = 'green';

const GRID = 1024;
const rect = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
/** A shape and its reflection in the upright through the middle. */
const pair = (shape) => `${shape}<g transform="translate(${GRID} 0) scale(-1 1)">${shape}</g>`;

/* ---- glyphs: each a list of layers, back to front, drawn around the centre of the 1024 grid ---- */

/* A barbell seen from the front: the bar behind, two plates on each side in front of it. */
const barbell = [
  rect(176, 481, 672, 62, 31),
  pair(rect(228, 374, 80, 276, 38)),
  pair(rect(324, 302, 104, 420, 48)),
];

/* The same on a slant: a dumbbell being lifted. */
const slanted = barbell.map((layer) => `<g transform="rotate(-38 512 512)">${layer}</g>`);

/* A weight plate seen face on, with its three grips and the hole for the bar cut through it. */
const grip = (turn) => `<rect x="430" y="270" width="164" height="76" rx="38" transform="rotate(${turn} 512 512)"/>`;
const plate = ['<g mask="url(#cut)"><circle cx="512" cy="512" r="308"/></g>'];
const plateCut = `<mask id="cut"><rect width="${GRID}" height="${GRID}" fill="#FFFFFF"/><g fill="#000000"><circle cx="512" cy="512" r="60"/>${grip(0)}${grip(120)}${grip(240)}</g></mask>`;

/*
 * The options.
 *   bg     the tile: top, middle, bottom
 *   ink    the glyph: top, bottom
 *   rim    the light along its upper edges
 *   deep   its shadow and its lower edges, a dark shade of the tile
 *   shadow how strong that shadow is
 *   glow   a light behind the glyph, for a dark tile
 */
const OPTIONS = {
  green: { no: 1, glyph: barbell, scale: 1.04, bg: ['#5CEBA3', '#1FC57B', '#068E58'], ink: ['#FFFFFF', '#F1FCF6'], rim: '#FFFFFF', deep: '#04563A', shadow: 0.34 },
  black: { no: 2, glyph: barbell, scale: 1.04, bg: ['#3A3D42', '#17181B', '#050506'], ink: ['#8CF8C8', '#1FCB80'], rim: '#DFFFF1', deep: '#000000', shadow: 0.6, glow: '#2BE08F' },
  white: { no: 3, glyph: barbell, scale: 1.04, bg: ['#FFFFFF', '#F7F8FA', '#E6E8EE'], ink: ['#3BDD95', '#0A8F5B'], rim: '#C9FFE6', deep: '#0B5F3F', shadow: 0.26 },
  ember: { no: 4, glyph: slanted, scale: 1, bg: ['#FFC24D', '#FF8A34', '#F2472F'], ink: ['#FFFFFF', '#FFF4EC'], rim: '#FFFFFF', deep: '#8F1E12', shadow: 0.32 },
  ocean: { no: 5, glyph: plate, defs: plateCut, scale: 1, bg: ['#62C9FF', '#2A8CF5', '#1554D6'], ink: ['#FFFFFF', '#EEF5FF'], rim: '#FFFFFF', deep: '#0B2F86', shadow: 0.34 },
  graphite: { no: 6, glyph: barbell, scale: 1.04, bg: ['#A9AEB8', '#6C717C', '#3C3F47'], ink: ['#FFFFFF', '#EEF0F4'], rim: '#FFFFFF', deep: '#1D1F24', shadow: 0.36 },
};

/**
 * One option as an SVG.
 * corner: radius of the tile's corners on the 1024 grid (0 fills the square)
 * shrink: the glyph's size relative to the drawing
 * sized: give the drawing a size in pixels, which a browser needs to draw it at one
 */
function drawing(name, { corner = 0, shrink = 1, sized = false } = {}) {
  const { glyph, defs = '', scale, bg, ink, rim, deep, shadow, glow } = OPTIONS[name];
  const place = `transform="translate(512 512) scale(${(scale * shrink).toFixed(3)}) translate(-512 -512)"`;
  const title = name[0].toUpperCase() + name.slice(1);
  // Each layer: its soft shadow, its close shadow, then the pane itself. The one at the back lets a little of the tile through.
  const layers = glyph.map((shapes, i) => `
      <g transform="translate(0 20)" fill="${deep}" opacity="${shadow}" filter="url(#soft)">${shapes}</g>
      <g transform="translate(0 6)" fill="${deep}" opacity="${(shadow * 0.55).toFixed(2)}" filter="url(#close)">${shapes}</g>
      <g fill="url(#ink)" filter="url(#glass)"${i === 0 && glyph.length > 1 ? ' opacity="0.9"' : ''}>${shapes}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}"${sized ? ` width="${GRID}" height="${GRID}"` : ''}>
  <title>Workout Tracker: ${title}</title>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${bg[0]}"/>
      <stop offset="0.5" stop-color="${bg[1]}"/>
      <stop offset="1" stop-color="${bg[2]}"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.2"/>
      <stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="300" x2="0" y2="730">
      <stop offset="0" stop-color="${ink[0]}"/>
      <stop offset="1" stop-color="${ink[1]}"/>
    </linearGradient>${glow ? `
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${glow}" stop-opacity="0.3"/>
      <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>` : ''}
    <filter id="soft" x="-30%" y="-30%" width="160%" height="170%">
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <filter id="close" x="-20%" y="-20%" width="140%" height="150%">
      <feGaussianBlur stdDeviation="5"/>
    </filter>
    <filter id="glass" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feOffset in="SourceAlpha" dx="3" dy="7" result="lower"/>
      <feComposite in="SourceAlpha" in2="lower" operator="out" result="top"/>
      <feGaussianBlur in="top" stdDeviation="1.4" result="topSoft"/>
      <feFlood flood-color="${rim}" flood-opacity="1" result="rimColour"/>
      <feComposite in="rimColour" in2="topSoft" operator="in" result="rimEdge"/>
      <feOffset in="SourceAlpha" dx="-3" dy="-9" result="higher"/>
      <feComposite in="SourceAlpha" in2="higher" operator="out" result="bottom"/>
      <feGaussianBlur in="bottom" stdDeviation="3" result="bottomSoft"/>
      <feFlood flood-color="${deep}" flood-opacity="0.2" result="deepColour"/>
      <feComposite in="deepColour" in2="bottomSoft" operator="in" result="deepEdge"/>
      <feMerge result="lit">
        <feMergeNode in="SourceGraphic"/>
        <feMergeNode in="deepEdge"/>
        <feMergeNode in="rimEdge"/>
      </feMerge>
      <feComposite in="lit" in2="SourceAlpha" operator="in"/>
    </filter>
    <clipPath id="tile"><rect width="${GRID}" height="${GRID}" rx="${corner}"/></clipPath>
    ${defs}
  </defs>
  <g clip-path="url(#tile)">
    <rect width="${GRID}" height="${GRID}" fill="url(#bg)"/>
    <rect width="${GRID}" height="${GRID}" fill="url(#sheen)"/>${glow ? `
    <rect width="${GRID}" height="${GRID}" fill="url(#glow)"/>` : ''}
    <g ${place}>${layers}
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
