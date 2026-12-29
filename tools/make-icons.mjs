/**
 * Draws the app's Home Screen icons and writes them to icons/.
 *
 *   npm run icons                              every icon the owner can choose, and the standard set
 *   node tools/make-icons.mjs --all <folder>   every icon as an SVG, to compare them
 *
 * An icon is a drawing on a tile: four drawings (themes.js lists them as
 * ICON_DESIGNS) on twelve tiles (ICON_COLOURS), so forty-eight in all. Each is
 * written as icons/app-<drawing>-<tile>.png, 180 by 180, filling the square.
 * The one in DEFAULT_ICON is also written under the names the page and the
 * manifest ask for.
 *
 * Commit the files it writes. The phone takes the Home Screen icon when the
 * app is added to the Home Screen, so a different icon shows only on an app
 * added after it was chosen (Settings, App Icon, in the app, explains how).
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
import { ICON_DESIGNS, ICON_COLOURS, DEFAULT_ICON, iconId, parseIcon } from '../themes.js';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));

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
const dumbbell = barbell.map((layer) => `<g transform="rotate(-38 512 512)">${layer}</g>`);

/* A weight plate seen face on, with its three grips and the hole for the bar cut through it. */
const grip = (turn) => `<rect x="430" y="270" width="164" height="76" rx="38" transform="rotate(${turn} 512 512)"/>`;
const plate = ['<g mask="url(#cut)"><circle cx="512" cy="512" r="308"/></g>'];
const plateCut = `<mask id="cut"><rect width="${GRID}" height="${GRID}" fill="#FFFFFF"/><g fill="#000000"><circle cx="512" cy="512" r="60"/>${grip(0)}${grip(120)}${grip(240)}</g></mask>`;

/* Three bars, each taller than the last: the weights going up. Each is a pane of its own. */
const bars = [rect(246, 542, 148, 250, 52), rect(438, 392, 148, 400, 52), rect(630, 232, 148, 560, 52)];

/* The drawings, by the ids themes.js gives them. `scale` evens out how large each looks on the tile. */
const GLYPHS = {
  barbell: { layers: barbell, scale: 1.04 },
  dumbbell: { layers: dumbbell, scale: 1 },
  plate: { layers: plate, defs: plateCut, scale: 1 },
  bars: { layers: bars, scale: 0.96 },
};

/*
 * The tiles, by the ids themes.js gives them.
 *   bg     the tile: top, middle, bottom
 *   ink    the glyph: top, bottom
 *   rim    the light along its upper edges
 *   deep   its shadow and its lower edges, a dark shade of the tile
 *   shadow how strong that shadow is
 *   glow   a light behind the glyph, for a dark tile
 */
const WHITE_INK = { ink: ['#FFFFFF', '#F3F6FA'], rim: '#FFFFFF' };
const TILES = {
  green: { bg: ['#5CEBA3', '#1FC57B', '#068E58'], ...WHITE_INK, deep: '#04563A', shadow: 0.34 },
  teal: { bg: ['#6FECEA', '#1BBBC8', '#07808F'], ...WHITE_INK, deep: '#045562', shadow: 0.34 },
  blue: { bg: ['#62C9FF', '#2A8CF5', '#1554D6'], ...WHITE_INK, deep: '#0B2F86', shadow: 0.34 },
  indigo: { bg: ['#A3A5FF', '#6360F2', '#3A2FC4'], ...WHITE_INK, deep: '#1F1878', shadow: 0.36 },
  purple: { bg: ['#D7A4FF', '#A45BF3', '#6E28C9'], ...WHITE_INK, deep: '#3F147A', shadow: 0.36 },
  pink: { bg: ['#FFA3C8', '#F4568F', '#CB2064'], ...WHITE_INK, deep: '#7A0F3C', shadow: 0.34 },
  red: { bg: ['#FF9F8C', '#F4544B', '#C9242B'], ...WHITE_INK, deep: '#7A1217', shadow: 0.34 },
  orange: { bg: ['#FFC24D', '#FF8A34', '#F2472F'], ...WHITE_INK, deep: '#8F1E12', shadow: 0.32 },
  gold: { bg: ['#FFDB6B', '#F6A823', '#D77A0C'], ...WHITE_INK, deep: '#7C4304', shadow: 0.4 },
  graphite: { bg: ['#A9AEB8', '#6C717C', '#3C3F47'], ...WHITE_INK, deep: '#1D1F24', shadow: 0.36 },
  black: { bg: ['#3A3D42', '#17181B', '#050506'], ink: ['#FFFFFF', '#C3C8D2'], rim: '#FFFFFF', deep: '#000000', shadow: 0.6, glow: '#9AA4B8' },
  white: { bg: ['#FFFFFF', '#F7F8FA', '#E6E8EE'], ink: ['#6A707C', '#2B2E36'], rim: '#C9CED8', deep: '#1D1F24', shadow: 0.22 },
};

for (const design of ICON_DESIGNS) if (!GLYPHS[design.id]) throw new Error(`themes.js lists a drawing this tool cannot make: ${design.id}`);
for (const colour of ICON_COLOURS) if (!TILES[colour.id]) throw new Error(`themes.js lists a tile this tool cannot make: ${colour.id}`);

/**
 * One icon as an SVG, by its id ("barbell-green").
 * corner: radius of the tile's corners on the 1024 grid (0 fills the square)
 * shrink: the glyph's size relative to the drawing
 * sized: give the drawing a size in pixels, which a browser needs to draw it at one
 */
function drawing(id, { corner = 0, shrink = 1, sized = false } = {}) {
  const icon = parseIcon(id);
  if (!icon) throw new Error(`There is no icon called "${id}"`);
  const { layers: glyph, defs = '', scale } = GLYPHS[icon.design.id];
  const { bg, ink, rim, deep, shadow, glow } = TILES[icon.colour.id];
  const place = `transform="translate(512 512) scale(${(scale * shrink).toFixed(3)}) translate(-512 -512)"`;
  const title = `${icon.design.name}, ${icon.colour.name}`;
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

/* ---- PNG: 8-bit RGBA. Each row is stored the way that makes it smallest, as the format allows. ---- */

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

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/**
 * One row, filtered each of the five ways the format has; the one whose bytes
 * are nearest to nothing is kept, which is the one that packs best.
 */
function filterRow(row, above) {
  const n = row.length;
  let best = null;
  let bestScore = Infinity;
  for (let type = 0; type < 5; type++) {
    const out = Buffer.alloc(n + 1);
    out[0] = type;
    let score = 0;
    for (let i = 0; i < n; i++) {
      const left = i >= 4 ? row[i - 4] : 0;
      const up = above ? above[i] : 0;
      const corner = above && i >= 4 ? above[i - 4] : 0;
      const guess = type === 0 ? 0 : type === 1 ? left : type === 2 ? up : type === 3 ? (left + up) >> 1 : paeth(left, up, corner);
      const value = (row[i] - guess) & 0xff;
      out[i + 1] = value;
      score += value < 128 ? value : 256 - value;
    }
    if (score < bestScore) { best = out; bestScore = score; }
  }
  return best;
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  const stride = size * 4;
  const rows = [];
  for (let row = 0; row < size; row++) {
    rows.push(filterRow(pixels.subarray(row * stride, (row + 1) * stride), row ? pixels.subarray((row - 1) * stride, row * stride) : null));
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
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
const every = ICON_DESIGNS.flatMap((design) => ICON_COLOURS.map((colour) => iconId(design.id, colour.id)));

if (args[0] === '--all') {
  const folder = args[1];
  if (!folder) throw new Error('Name a folder to write the icons to: node tools/make-icons.mjs --all <folder>');
  mkdirSync(folder, { recursive: true });
  for (const id of every) writeFileSync(join(folder, `${id}.svg`), drawing(id, { corner: 230 }), 'utf8');
  console.log(`${every.length} drawings written to ${folder}`);
} else {
  const { launch } = await import('../tests/ui/browser.mjs');
  const browser = await launch();
  try {
    mkdirSync(OUT, { recursive: true });
    const write = async (file, size, id, options = {}) => {
      const data = png(size, await pixelsOf(browser.page, drawing(id, { ...options, sized: true }), size));
      writeFileSync(OUT + file, data);
      return data.length;
    };
    // Every icon the owner can choose. iOS rounds the corners itself, so each fills the square.
    let bytes = 0;
    for (const id of every) bytes += await write(`app-${id}.png`, 180, id);
    console.log(`icons/app-*.png  ${every.length} icons, 180 x 180, ${Math.round(bytes / 1024)} KB in all`);

    // The standard set, in the icon the app starts with.
    const ROUND = 230; // of 1024, as the corners of a Home Screen icon
    const files = [
      ['apple-touch-icon.png', 180, {}],
      ['icon-192.png', 192, { corner: ROUND }],
      ['icon-512.png', 512, { corner: ROUND }],
      // Maskable icons may be cropped to a circle; the glyph stays well inside it.
      ['icon-maskable-512.png', 512, { shrink: 0.88 }],
    ];
    for (const [file, size, options] of files) {
      await write(file, size, DEFAULT_ICON, options);
      console.log(`icons/${file}  ${size} x ${size}`);
    }
    writeFileSync(`${OUT}icon.svg`, drawing(DEFAULT_ICON, { corner: ROUND }), 'utf8');
    console.log(`icons/icon.svg  (${DEFAULT_ICON}, drawn by ${browser.engine})`);
  } finally {
    await browser.close();
  }
}
