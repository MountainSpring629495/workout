/**
 * The colour themes and the Home Screen icons: what themes.js lists, the
 * styles have, and everything written on glass can be read. The contrast of
 * every theme is worked out from styles.css itself, for the place on the page
 * where it is worst: where the light behind the page is strongest.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TINTS, ICON_DESIGNS, ICON_COLOURS, ICON_IDS, DEFAULT_TINT, DEFAULT_ICON, isTint, isIcon, parseIcon, iconId, iconFile, iconName, tintName } from '../themes.js';

const css = readFileSync(fileURLToPath(new URL('../styles.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/* ---- reading the styles ---- */

const declarations = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const tintBlocks = (text) => Object.fromEntries([...text.matchAll(/:root\[data-tint="([a-z]+)"\]\s*\{([^}]*)\}/g)].map((m) => [m[1], declarations(m[2])]));

const LIGHT = declarations(css.match(/:root\s*\{([^}]*)\}/)[1]);
const DARK = declarations(css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/)[1]);
// The themes come twice: as they stand, and again inside a second block for a dark page.
const darkThemesAt = css.indexOf('@media (prefers-color-scheme: dark)', css.indexOf(':root[data-tint='));
const LIGHT_TINTS = tintBlocks(css.slice(0, darkThemesAt));
const DARK_TINTS = tintBlocks(css.slice(darkThemesAt, css.indexOf('@media (prefers-reduced-transparency')));

/* ---- colour arithmetic ---- */

const hex = (text) => { const n = parseInt(text.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** "#RRGGBB" or "rgba(r, g, b, a)" as [[r, g, b], alpha]. */
function colour(text) {
  if (/^#[0-9a-f]{6}$/i.test(text)) return [hex(text), 1];
  const m = text.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);
  assert.ok(m, `cannot read the colour ${text}`);
  return [[Number(m[1]), Number(m[2]), Number(m[3])], m[4] == null ? 1 : Number(m[4])];
}
const over = (top, alpha, under) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

/** "color-mix(in srgb, var(--tint-1) 24%, transparent)" as { of: '--tint-1', share: 0.24 }. */
function glow(text) {
  const m = text.match(/^color-mix\(in srgb, var\((--tint-[12])\) (\d+)%, transparent\)$/);
  assert.ok(m, `cannot read the glow ${text}`);
  return { of: m[1], share: Number(m[2]) / 100 };
}

/** The two ends of a pane's fill, each as [[r, g, b], alpha]. */
function paneStops(text) {
  const stops = [...text.matchAll(/rgba\([^)]+\)/g)].map((m) => colour(m[0]));
  assert.equal(stops.length, 2, `a pane is a gradient between two colours: ${text}`);
  return stops;
}

/** How much darker the foot of a button is than its top: the share of the button's colour left there. */
const BUTTON_FOOT = Number(css.match(/\.btn-primary, \.btn-danger\s*\{[^}]*color-mix\(in srgb, var\(--btn\) (\d+)%, #000000\)/)[1]) / 100;

/** Every figure a theme needs, in one appearance: the theme's own values over that appearance's, over the light one's. */
function resolve(tint, dark) {
  const values = { ...LIGHT, ...(LIGHT_TINTS[tint] || {}), ...(dark ? DARK : {}), ...(dark ? DARK_TINTS[tint] || {} : {}) };
  const bg = hex(values['--bg']);
  const tintOf = (name) => hex(values[name]);
  const g1 = glow(values['--glow-1']);
  const g2 = glow(values['--glow-2']);
  const g3 = glow(values['--glow-3']);
  // Where the light is strongest: the first glow at its full strength with half of the second over it.
  const back = over(tintOf(g2.of), g2.share * 0.5, over(tintOf(g1.of), g1.share, bg));
  // The foot of the page, where the bottom glow is at its strongest.
  const foot = over(tintOf(g3.of), g3.share, bg);
  const panes = paneStops(values['--card']).map(([rgb, alpha]) => over(rgb, alpha, back));
  const ink = (name, under) => { const [rgb, alpha] = colour(values[name]); return over(rgb, alpha, under); };
  return { values, bg, back, foot, panes, ink, accent: hex(values['--accent']), accentInk: hex(values['--accent-ink']) };
}

const AA = 4.5;
const worst = (ratios) => Math.min(...ratios);
const figure = (n) => n.toFixed(2);

/* ---- tests ---- */

describe('what can be chosen', () => {
  test('ten themes and forty-eight icons, each named once', () => {
    assert.equal(TINTS.length, 10);
    assert.equal(new Set(TINTS.map((t) => t.id)).size, 10);
    assert.equal(ICON_DESIGNS.length, 4);
    assert.equal(ICON_COLOURS.length, 12);
    assert.equal(ICON_IDS.length, 48);
    assert.equal(new Set(ICON_IDS).size, 48);
    // An icon comes in every theme colour, and in two with no colour.
    assert.deepEqual(ICON_COLOURS.map((c) => c.id), [...TINTS.map((t) => t.id), 'black', 'white']);
  });

  test('the app starts green, with the green barbell', () => {
    assert.equal(DEFAULT_TINT, 'green');
    assert.equal(TINTS[0].id, DEFAULT_TINT);
    assert.equal(DEFAULT_ICON, 'barbell-green');
    assert.ok(isTint(DEFAULT_TINT));
    assert.ok(isIcon(DEFAULT_ICON));
  });

  test('an icon id is a drawing and a tile', () => {
    assert.equal(iconId('dumbbell', 'blue'), 'dumbbell-blue');
    assert.deepEqual(parseIcon('dumbbell-blue'), { design: ICON_DESIGNS[1], colour: ICON_COLOURS[2] });
    assert.equal(iconName('dumbbell-blue'), 'Dumbbell, Blue');
    assert.equal(iconFile('dumbbell-blue'), 'icons/app-dumbbell-blue.png');
    assert.equal(tintName('graphite'), 'Graphite');
  });

  test('anything that is not an icon or a theme is refused, and its file is the default one', () => {
    for (const bad of [null, undefined, 42, '', 'barbell', 'barbell-', '-green', 'kettlebell-green', 'barbell-mauve', 'barbell-green-2', '../secret', 'barbell-green.png']) {
      assert.equal(isIcon(bad), false, String(bad));
      assert.equal(parseIcon(bad), null, String(bad));
      assert.equal(iconFile(bad), 'icons/app-barbell-green.png', String(bad));
    }
    for (const bad of [null, undefined, '', 'mauve', 'Green', 'black']) assert.equal(isTint(bad), false, String(bad));
    assert.equal(iconName('nothing'), '');
    assert.equal(tintName('nothing'), '');
  });
});

describe('the themes in styles.css', () => {
  const others = TINTS.map((t) => t.id).filter((id) => id !== DEFAULT_TINT);

  test('every theme has its colours for a light page and for a dark one, and no other theme does', () => {
    assert.deepEqual(Object.keys(LIGHT_TINTS).sort(), [...others].sort());
    assert.deepEqual(Object.keys(DARK_TINTS).sort(), [...others].sort());
    for (const id of others) {
      assert.deepEqual(Object.keys(LIGHT_TINTS[id]).sort(), ['--accent', '--accent-deep', '--tint-1', '--tint-2'], id);
      assert.deepEqual(Object.keys(DARK_TINTS[id]), ['--accent'], id);
      // On a light page the accent is the deep one.
      assert.equal(LIGHT_TINTS[id]['--accent'], LIGHT_TINTS[id]['--accent-deep'], id);
    }
    // Green is the one written into the main blocks.
    for (const name of ['--accent', '--accent-deep', '--tint-1', '--tint-2']) assert.match(LIGHT[name], /^#[0-9A-F]{6}$/);
    assert.match(DARK['--accent'], /^#[0-9A-F]{6}$/);
    assert.equal(DARK['--accent-deep'], undefined, 'the deep accent is the same in both appearances');
  });

  test('every colour a disc can be has its class', () => {
    for (const colour of ICON_COLOURS) assert.match(css, new RegExp(`\\.c-${colour.id}\\s*\\{[^}]*--c1:\\s*#[0-9A-F]{6};\\s*--c2:\\s*#[0-9A-F]{6};`), colour.id);
  });

  test('the theme is an attribute on the page, never a rule in a script', () => {
    const app = readFileSync(fileURLToPath(new URL('../app.js', import.meta.url)), 'utf8');
    assert.match(app, /page\.dataset\.tint = tint/);
    assert.match(app, /link\.setAttribute\('href', file\)/);
  });
});

describe('everything written on glass can be read, in every theme and both appearances', () => {
  for (const { id, name } of TINTS) {
    for (const dark of [false, true]) {
      test(`${name}, ${dark ? 'dark' : 'light'}`, () => {
        const t = resolve(id, dark);
        const checks = {
          // The accent as words: on a pane, and on the bare page at its foot (where "Back" and "Restore" sit).
          'the accent on a pane': worst(t.panes.map((pane) => contrast(t.accent, pane))),
          'the accent at the foot of the page': contrast(t.accent, t.foot),
          // The words on a button, at the top of it and at its darker foot.
          'the words on a button': worst([contrast(t.accentInk, t.accent), contrast(t.accentInk, over(t.accent, BUTTON_FOOT, [0, 0, 0]))]),
          // Secondary text: on the bare page where the light is strongest, and on a pane there.
          'secondary text on the page': contrast(t.ink('--text-2', t.back), t.back),
          'secondary text on a pane': worst(t.panes.map((pane) => contrast(t.ink('--text-2', pane), pane))),
          'small print on a pane': worst(t.panes.map((pane) => contrast(t.ink('--text-3', pane), pane))),
          // A result keeps its colour whatever the theme, so it is read against every theme's panes.
          'a good result on a pane': worst(t.panes.map((pane) => contrast(t.ink('--good', pane), pane))),
          'a miss on a pane': worst(t.panes.map((pane) => contrast(t.ink('--warn', pane), pane))),
          'a warning on a pane': worst(t.panes.map((pane) => contrast(t.ink('--danger', pane), pane))),
        };
        for (const [what, ratio] of Object.entries(checks)) assert.ok(ratio >= AA, `${what}: ${figure(ratio)} to 1`);
      });
    }
  }

  test('the tick on the white knob of the set to do next can be seen, in every theme', () => {
    for (const { id } of TINTS) {
      const deep = hex({ ...LIGHT, ...(LIGHT_TINTS[id] || {}) }['--accent-deep']);
      assert.ok(contrast(deep, [255, 255, 255]) >= AA, `${id}: ${figure(contrast(deep, [255, 255, 255]))} to 1`);
    }
  });

  test('the page itself keeps the phone\u2019s own background colours', () => {
    assert.equal(LIGHT['--bg'], '#F2F2F7');
    assert.equal(DARK['--bg'], '#000000');
  });
});
