/**
 * Checks on the files that are deployed: the offline file list is complete,
 * the versions agree, every address is relative, and nothing in the app can
 * ask another site for anything.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { APP_VERSION } from '../version.js';
import { ICON_IDS, DEFAULT_ICON, iconFile } from '../themes.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

/* What is deployed: the page, its styles and modules, the manifest and the icons. */
function shippedFiles() {
  const out = ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js'];
  for (const name of readdirSync(ROOT)) {
    if (name.endsWith('.js') && name !== 'sw.js') out.push(name);
  }
  for (const dir of ['screens', 'icons']) {
    for (const name of readdirSync(join(ROOT, dir))) out.push(`${dir}/${name}`);
  }
  return out.sort();
}

const SHIPPED = shippedFiles();
const MODULES = SHIPPED.filter((f) => f.endsWith('.js') && f !== 'sw.js');
const sw = read('sw.js');
const precached = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe('versions', () => {
  test('the service worker and the app carry the same version', () => {
    const version = sw.match(/const VERSION = '([^']+)';/)[1];
    assert.equal(version, APP_VERSION);
  });

  test('the version is a plain three-part number', () => {
    assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  });

  test('package.json and its lock file carry it too', () => {
    assert.equal(JSON.parse(read('package.json')).version, APP_VERSION);
    const lock = JSON.parse(read('package-lock.json'));
    assert.equal(lock.version, APP_VERSION);
    assert.equal(lock.packages[''].version, APP_VERSION);
  });
});

describe('dependencies', () => {
  test('the app needs nothing installed: the one package listed is for the WebKit tests', () => {
    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.dependencies, undefined);
    assert.deepEqual(Object.keys(pkg.devDependencies), ['playwright-core']);
    // Pinned, so the tests run on the same WebKit build until it is changed on purpose.
    assert.match(pkg.devDependencies['playwright-core'], /^\d+\.\d+\.\d+$/);
  });
});

describe('offline file list', () => {
  test('saves every deployed file, and nothing that is not deployed', () => {
    const expected = SHIPPED.filter((f) => f !== 'sw.js');
    assert.deepEqual([...precached].sort(), expected);
  });

  test('has no duplicates and only relative paths', () => {
    assert.equal(new Set(precached).size, precached.length);
    for (const path of precached) assert.doesNotMatch(path, /^(\/|\.\.|[a-z]+:)/i, path);
  });

  test('old caches are deleted on activation and the worker never takes over unasked', () => {
    assert.match(sw, /caches\.delete/);
    assert.match(sw, /event\.data === 'skip-waiting'/);
    // skipWaiting may only be called in answer to that message.
    assert.equal(sw.match(/skipWaiting\(\)/g).length, 1);
  });

  test('the worker asks the network for two things only: its own file list, and a file of this site it has not saved', () => {
    const asked = [...sw.matchAll(/\bfetch\s*\(([^)]*)/g)].map((m) => m[1].trim());
    assert.deepEqual(asked, ["new Request(`${path}?v=${VERSION}`, { cache: 'reload' }", 'request']);
    // A request for another site is never answered or repeated by the worker.
    assert.match(sw, /if \(url\.origin !== self\.location\.origin\) return;/);
    assert.ok(sw.indexOf('url.origin !== self.location.origin') < sw.indexOf('event.respondWith'));
  });

  test('the worker loads no other script', () => {
    assert.doesNotMatch(sw, /importScripts|\bimport\s*[({'"]|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  });
});

describe('styles.css', () => {
  const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

  test('sizes the page with dynamic viewport units, never 100vh', () => {
    assert.doesNotMatch(css, /\b100vh\b/);
    assert.match(css, /height:\s*100dvh/);
  });

  test('gives the page an explicit background in both themes, which Safari uses to tint its bars', () => {
    assert.match(css, /\bhtml\s*\{[^}]*background:\s*var\(--bg\)/);
    assert.match(css, /\bbody\s*\{[^}]*background:\s*var\(--bg\)/);
    const light = css.match(/:root\s*\{([^}]*)\}/)[1];
    const dark = css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/)[1];
    assert.match(light, /--bg:\s*#[0-9A-F]{6};/i);
    assert.match(dark, /--bg:\s*#[0-9A-F]{6};/i);
    assert.match(light, /color-scheme:\s*light dark/);
  });

  test('fixes nothing to the screen, so no element can tint the status area or the Home indicator', () => {
    assert.doesNotMatch(css, /position:\s*fixed/);
  });

  test('keeps clear of the notch and the Home indicator', () => {
    assert.match(css, /env\(safe-area-inset-top/);
    assert.match(css, /env\(safe-area-inset-bottom/);
  });

  test('on an iPhone\u2019s Home Screen, every screen starts below the strip that iOS fades at the top of the page', () => {
    const root = css.match(/:root\s*\{([^}]*)\}/)[1];
    assert.match(root, /--edge-gap:\s*0px;/, 'in a browser nothing is added');
    assert.match(root, /--safe-top:\s*calc\(env\(safe-area-inset-top, 0px\) \+ var\(--edge-gap\)\);/);
    const home = css.match(/:root\[data-home="ios"\]\s*\{([^}]*)\}/);
    assert.ok(home, 'a page marked as an app on an iPhone\u2019s Home Screen has a rule of its own');
    const gap = Number(home[1].match(/--edge-gap:\s*(\d+)px;/)[1]);
    assert.ok(gap >= 20 && gap <= 32, `the strip left empty is ${gap}px`);
    // Whatever starts at the top starts from --safe-top, so nothing can forget the strip.
    assert.equal(css.match(/env\(safe-area-inset-top/g).length, 1);
    // The phone says where the app is through navigator.standalone, which only iOS has.
    assert.match(read('app.js'), /app\.homeScreen = navigator\.standalone === true \? 'ios' : null;/);
  });

  test('controls do not zoom on a double tap, select text, or show the long-press callout', () => {
    assert.match(css, /touch-action:\s*manipulation/);
    assert.match(css, /-webkit-user-select:\s*none/);
    assert.match(css, /-webkit-touch-callout:\s*none/);
    assert.match(css, /overscroll-behavior:\s*(none|contain)/);
  });

  test('motion is switched off when the phone asks for less of it', () => {
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  });

  test('nothing on the page is left "animating" once it has arrived: only the screen that leaves holds its last frame', () => {
    // An animation that keeps its end state stays on the element for as long as the rule applies. The browser
    // tests wait for the page to be still, and so does anything else that asks the page what is moving.
    const holding = [...css.matchAll(/([^{}]+)\{[^{}]*animation:[^;{}]*\b(forwards|both)\b[^;{}]*;?[^{}]*\}/g)].map((m) => m[1].trim());
    assert.ok(holding.length >= 5, `found ${holding.length} rules`);
    for (const selector of holding) assert.match(selector, /^(\.screen-ghost\.leave-[a-z-]+|\.boot)$/, `${selector} holds its last frame`);
    // Put into the layer behind the app, the screen that leaves would play every arrival in it again. It leaves as it stood.
    assert.match(css, /\.screen-ghost \*, \.screen-ghost \*::before, \.screen-ghost \*::after\s*\{\s*animation:\s*none !important;\s*\}/);
    // The screen that leaves is kept out of the page's own tree, and with less motion it is not kept at all.
    const shell = read('app.js');
    assert.match(shell, /attachShadow\(\{ mode: 'closed' \}\)/);
    assert.match(shell, /&& !reducedMotion\(\)\) ghosts\.show\(/);
    assert.match(read('ui.js'), /export function flip\(selector, change\) \{\n  if \(lessMotion\(\)\) return change\(\);/);
  });

  test('what floats turns solid when the phone asks for less transparency, and lines firmer when it asks for more contrast', () => {
    const calm = css.match(/@media \(prefers-reduced-transparency: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/);
    assert.ok(calm, 'there is no Reduce Transparency block');
    assert.match(calm[1], /--blur:\s*none/);
    assert.match(calm[1], /--glass:\s*var\(--surface\)/);
    assert.match(css, /@media \(prefers-contrast: more\)/);
  });

  test('light and dark come from the phone alone: the app has no theme switch of its own', () => {
    assert.match(css, /@media \(prefers-color-scheme: dark\)/);
    assert.doesNotMatch(css, /\[data-theme|\.theme-|\.is-dark|\.dark\b/);
    for (const file of MODULES) assert.doesNotMatch(read(file), /prefers-color-scheme|data-theme|colorScheme/, `${file} sets the appearance itself`);
  });

  test('loads nothing: no imports, no web fonts, no images by address', () => {
    assert.doesNotMatch(css, /@import|@font-face|url\s*\(/);
  });

  test('every face is the phone\u2019s own: San Francisco for text, its rounded cut for figures', () => {
    const light = css.match(/:root\s*\{([^}]*)\}/)[1];
    // The system face first, so that it is San Francisco on the phone; the names after it are for other computers.
    assert.match(light, /--body:\s*-apple-system,\s*system-ui,/);
    assert.match(light, /--round:\s*ui-rounded,\s*"SF Pro Rounded",\s*-apple-system,/);
    // Nothing sets a face of its own: every rule takes one of the two, or inherits.
    const families = [...css.matchAll(/font-family:\s*([^;}]+)/g)].map((m) => m[1].trim());
    assert.ok(families.length > 5);
    for (const family of families) assert.equal(family, 'var(--round)', `a rule sets font-family: ${family}`);
    const shorthands = [...css.matchAll(/[\s;{]font:\s*([^;}]+)/g)].map((m) => m[1].trim());
    assert.deepEqual(shorthands.sort(), ['17px/22px var(--body)', 'inherit']);
    // The spacing between letters is left to the face, which sets it for each size as the phone does.
    assert.doesNotMatch(css, /letter-spacing/);
  });
});

describe('modules', () => {
  test('every import is a relative path to a deployed file', () => {
    for (const file of MODULES) {
      const source = read(file);
      const imports = [...source.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'([^']+)';/gm)].map((m) => m[1]);
      for (const spec of imports) {
        assert.match(spec, /^\.\.?\//, `${file} imports ${spec}`);
        const target = posix.normalize(posix.join(posix.dirname(file), spec));
        assert.ok(SHIPPED.includes(target), `${file} imports ${spec}, which is not deployed`);
      }
    }
  });

  test('nothing in the app can make a network request of its own', () => {
    const banned = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\s*\(|importScripts|<script|document\.write|\beval\s*\(|new Function/;
    for (const file of MODULES) {
      const hit = read(file).match(banned);
      assert.equal(hit, null, `${file} contains ${hit && hit[0]}`);
    }
  });

  test('the only web addresses in deployed files are the SVG namespace', () => {
    for (const file of SHIPPED.filter((f) => !f.endsWith('.png'))) {
      const urls = read(file).match(/\b(?:https?|wss?|ftp):\/\/[^\s'"`)<>]+/g) || [];
      for (const url of urls) assert.equal(url, 'http://www.w3.org/2000/svg', `${file} mentions ${url}`);
      assert.doesNotMatch(read(file), /(^|[\s'"(=])\/\/[a-z0-9-]+\.[a-z]{2,}/i, `${file} has a protocol-relative address`);
    }
  });

  test('browser dialogs are never used', () => {
    // Comments may mention them; code may not call them.
    const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    for (const file of MODULES) {
      const hit = code(read(file)).match(/(?<![\w$.])(?:window\.|globalThis\.|self\.)?(alert|confirm|prompt)\s*\(/);
      assert.equal(hit, null, `${file} calls ${hit && hit[1]}()`);
    }
  });

  test('the app follows the phone\u2019s own program: no module but the program itself names the days of the brief\u2019s', () => {
    // DAYS and ROTATION are Overall, kept by name for tests and tools. A screen that used them would show Overall to a phone on Focus.
    const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    for (const file of MODULES) {
      if (file === 'program.js') continue;
      assert.doesNotMatch(code(read(file)), /\b(DAYS|ROTATION)\b/, file);
    }
  });

  test('the app object names nothing twice, so a piece of state can never take the place of an action', () => {
    // JavaScript allows it without a word: the later one wins, and writing to the field then removes the action.
    const source = read('app.js');
    const start = source.indexOf('const app = {');
    const end = source.indexOf('\n};', start);
    assert.ok(start > 0 && end > start);
    const names = [...source.slice(start, end).matchAll(/^  (?:async )?([A-Za-z_$][\w$]*)\s*(?:\(|:|,$)/gm)].map((m) => m[1]);
    assert.ok(names.length >= 30, `found ${names.length} names`);
    assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), []);
  });
});

describe('index.html', () => {
  const html = read('index.html');

  test('the Content Security Policy allows only this site', () => {
    const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const directives = Object.fromEntries(policy.split(';').map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }));
    assert.deepEqual(directives['default-src'], ["'self'"]);
    for (const [name, values] of Object.entries(directives)) {
      for (const value of values) assert.ok(value === "'self'" || value === "'none'", `${name} allows ${value}`);
    }
  });

  test('has no inline script or style, which the policy would block', () => {
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
    assert.doesNotMatch(html, /<style\b/i);
    assert.doesNotMatch(html, /\sstyle="/i);
    assert.doesNotMatch(html, /\son[a-z]+="/i);
  });

  test('every address is relative and points at a deployed file', () => {
    const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length >= 5);
    for (const ref of refs) {
      assert.doesNotMatch(ref, /^(\/|[a-z]+:)/i, ref);
      assert.ok(SHIPPED.includes(ref), `${ref} is not deployed`);
    }
  });

  test('is set up as a Home Screen web app', () => {
    assert.match(html, /viewport-fit=cover/);
    assert.match(html, /rel="manifest"/);
    assert.match(html, /rel="apple-touch-icon"/);
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  });

  test('asks search engines not to list it, and tells no other site where a visitor came from', () => {
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(html, /<meta name="referrer" content="no-referrer">/);
  });
});

describe('manifest', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));

  test('opens standalone from a relative address', () => {
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
  });

  test('its icons exist and are the size they claim', () => {
    assert.ok(manifest.icons.length >= 3);
    for (const icon of manifest.icons) {
      assert.doesNotMatch(icon.src, /^(\/|[a-z]+:)/i);
      assert.ok(SHIPPED.includes(icon.src), icon.src);
      if (!icon.src.endsWith('.png')) continue;
      const png = readFileSync(join(ROOT, icon.src));
      assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
      assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes);
    }
  });

  /* The pixels of an icon written by tools/make-icons.mjs: 8-bit RGBA, each row filtered one of the five ways the format has. */
  function pixelsOf(path) {
    const png = readFileSync(join(ROOT, path));
    assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG', `${path} is not a PNG`);
    const size = png.readUInt32BE(16);
    assert.equal(png.readUInt32BE(20), size, `${path} is not square`);
    assert.deepEqual([...png.subarray(24, 26)], [8, 6], `${path} is not 8-bit RGBA`);
    const parts = [];
    for (let at = 8; at < png.length;) {
      const length = png.readUInt32BE(at);
      if (png.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + length));
      at += 12 + length;
    }
    const raw = inflateSync(Buffer.concat(parts));
    const stride = size * 4;
    const out = Buffer.alloc(stride * size);
    const paeth = (a, b, c) => { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
    for (let y = 0; y < size; y++) {
      const type = raw[y * (stride + 1)];
      for (let i = 0; i < stride; i++) {
        const left = i >= 4 ? out[y * stride + i - 4] : 0;
        const up = y ? out[(y - 1) * stride + i] : 0;
        const corner = y && i >= 4 ? out[(y - 1) * stride + i - 4] : 0;
        const guess = type === 0 ? 0 : type === 1 ? left : type === 2 ? up : type === 3 ? (left + up) >> 1 : paeth(left, up, corner);
        out[y * stride + i] = (raw[y * (stride + 1) + 1 + i] + guess) & 0xff;
      }
    }
    return { size, data: out };
  }

  function alphaAt(path, x, y) {
    const { size, data } = pixelsOf(path);
    return data[(y * size + x) * 4 + 3];
  }

  test('the Home Screen icon is 180 by 180 and fills the square, so iOS can round it', () => {
    const png = readFileSync(join(ROOT, 'icons/apple-touch-icon.png'));
    assert.equal(png.readUInt32BE(16), 180);
    assert.equal(png.readUInt32BE(20), 180);
    for (const [x, y] of [[0, 0], [179, 0], [0, 179], [179, 179], [90, 90]]) {
      assert.equal(alphaAt('icons/apple-touch-icon.png', x, y), 255, `pixel ${x},${y} is not opaque`);
    }
  });

  test('every icon the owner can choose is there: 180 by 180, filling the square, and no two alike', () => {
    const files = readdirSync(join(ROOT, 'icons')).filter((name) => name.startsWith('app-')).sort();
    assert.deepEqual(files, ICON_IDS.map((id) => `app-${id}.png`).sort());
    assert.equal(ICON_IDS.length, 48);
    const seen = new Map();
    for (const id of ICON_IDS) {
      const { size, data } = pixelsOf(iconFile(id));
      assert.equal(size, 180, id);
      for (const [x, y] of [[0, 0], [179, 0], [0, 179], [179, 179], [90, 90]]) assert.equal(data[(y * 180 + x) * 4 + 3], 255, `${id}: pixel ${x},${y} is not opaque`);
      const print = data.toString('base64');
      assert.ok(!seen.has(print), `${id} is drawn the same as ${seen.get(print)}`);
      seen.set(print, id);
    }
  });

  test('the icon the page names before anything is chosen is the default one', () => {
    assert.deepEqual(pixelsOf('icons/apple-touch-icon.png'), pixelsOf(iconFile(DEFAULT_ICON)));
    assert.match(read('index.html'), /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  });

  test('the maskable icon fills the square and the plain icons have rounded corners', () => {
    assert.equal(alphaAt('icons/icon-maskable-512.png', 0, 0), 255);
    assert.equal(alphaAt('icons/icon-maskable-512.png', 511, 511), 255);
    assert.equal(alphaAt('icons/icon-512.png', 0, 0), 0);
    assert.equal(alphaAt('icons/icon-512.png', 256, 256), 255);
    assert.equal(alphaAt('icons/icon-192.png', 191, 191), 0);
  });
});

describe('the repository', () => {
  /* The repository is public, so nothing personal may be in it: no addresses, no account names, no paths from this computer. */
  const SKIP = new Set(['node_modules', '.git']);
  function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path, out); else out.push(path);
    }
    return out;
  }

  test('holds no e-mail addresses or paths from a personal computer', () => {
    for (const path of walk(ROOT)) {
      if (/\.(png|jpg|jpeg|gif|ico)$/i.test(path)) continue;
      const text = readFileSync(path, 'utf8');
      const name = path.slice(ROOT.length);
      assert.doesNotMatch(text, /[A-Z0-9._%+-]+@[A-Z0-9-]+\.[A-Z]{2,}/i, `${name} contains an e-mail address`);
      assert.doesNotMatch(text, /[A-Z]:\\Users\\|\/Users\/[a-z]|\/home\/[a-z]/i, `${name} contains a personal path`);
    }
  });

  test('holds no training log', () => {
    for (const path of walk(ROOT)) {
      const name = path.slice(ROOT.length);
      assert.doesNotMatch(name, /backup.*\.json$/i, `${name} looks like an exported log`);
      if (!name.endsWith('.json')) continue;
      const data = JSON.parse(readFileSync(path, 'utf8'));
      for (const key of ['schemaVersion', 'sessions', 'activeSession', 'exercises', 'lastBackupAt']) {
        assert.ok(!(key in data), `${name} holds workout data (${key})`);
      }
    }
  });

  test('is told to leave an exported backup out, should one be saved beside the code', () => {
    const ignored = read('.gitignore').split(/\r?\n/).map((line) => line.trim());
    assert.ok(ignored.includes('workout-backup-*.json'));
    // The pattern is the name the app gives its backups.
    assert.match(read('model.js'), /return `workout-backup-\$\{dateKey\}\.json`;/);
  });

  test('is told to leave out the settings a Claude session keeps for one computer', () => {
    const ignored = read('.gitignore').split(/\r?\n/).map((line) => line.trim());
    assert.ok(ignored.includes('.claude/settings.local.json'));
  });

  test('is served as it stands: GitHub Pages is told not to rebuild it', () => {
    assert.equal(read('.nojekyll'), '');
  });
});
