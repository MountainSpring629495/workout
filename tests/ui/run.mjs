/**
 * Browser tests: the app as the phone runs it.
 *
 *   npm run test:ui        on Chromium, with a browser already on the computer
 *   npm run test:webkit    on WebKit, the engine Safari uses (see webkit.mjs)
 *
 * The app is served the way GitHub Pages serves a project site (under a
 * sub-path, with its real service worker) and driven at 402 by 874, device
 * scale 3, with touch input. The run covers first-run setup, a full workout,
 * the summary, the dashboard and its lists, a program built from the exercise
 * library, turning the Progress views with a finger, what moves from one
 * screen to the next, themes and the choice of icon,
 * resume after a reload, backup export and import, working with the server
 * gone, and the update prompt. It fails on any request
 * that leaves the app's own address and on any error the page reports.
 *
 * What the screens show is checked against the same engine and session code
 * the unit tests cover, run here in Node with the same inputs.
 *
 * The steps build on each other, so after one fails the rest are skipped.
 * Set UI_SHOTS to a folder to keep a screenshot of each screen.
 */

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHONE } from './phone-page.mjs';
import { startServer } from '../../tools/serve.mjs';
import { defaultDoc, SCHEMA_VERSION } from '../../model.js';
import * as S from '../../session.js';
import * as A from '../../analytics.js';
import { DAYS, EXERCISES, GROUPS, PROGRAMS } from '../../program.js';
import { SOURCES, defaultSlot } from '../../exercises.js';
import { PLAYS, REP_MS, formBox, formParts, formStill } from '../../form.js';
import { fmtMinutes, fmtNumber, fmtWeight, outcomeText, localDateKey, WEEKDAYS_LONG } from '../../format.js';
import { APP_VERSION } from '../../version.js';

// The same steps run on either engine; only the driver differs.
const WEBKIT = process.env.UI_ENGINE === 'webkit' || process.argv.includes('--webkit');
const { launch } = await import(WEBKIT ? './webkit.mjs' : './browser.mjs');

const BASE = '/workout-tracker/';
const NEXT_VERSION = '9.9.9';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const iso = (ms) => new Date(ms).toISOString();
const clone = (value) => JSON.parse(JSON.stringify(value));

let server;
let port;
let origin;
let appUrl;
let browser;
let page;
let work;
let shots = null;
let shotNo = 0;
let failed = false;
const auditFindings = [];
let auditsReported = false;

/* ---------------------------- helpers ---------------------------- */

/** One step of the run. The steps share one phone, so nothing runs after a failure. */
function step(name, fn) {
  test(name, async (t) => {
    if (failed) { t.skip('an earlier step failed'); return; }
    try {
      await fn(t);
    } catch (error) {
      failed = true;
      const where = await page.evaluate(() => {
        const sheet = document.querySelector('.sheet');
        return `${document.getElementById('screen')?.dataset.key || 'no screen'}${sheet ? `, with the sheet "${sheet.getAttribute('aria-label')}"` : ''}`;
      }).catch(() => 'the page did not answer');
      if (shots) await page.screenshot(join(shots, `FAILED-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 48)}.png`)).catch(() => {});
      try { error.message = `${error.message}\n  (on screen: ${where})`; } catch { /* keep the error as it is */ }
      throw error;
    }
  });
}

const waitKey = (wanted) => page.waitFor(
  (k) => { const now = document.getElementById('screen')?.dataset.key || ''; return now === k || (k.endsWith('-') && now.startsWith(k)); },
  wanted, { timeout: 8000, what: `the ${wanted} screen` },
);

/** Wait until every change so far has been written to the phone's storage. */
const settled = () => page.evaluate(() => window.__app.idle().then(() => true));

/** The document as stored in IndexedDB, read without going through the app. */
const stored = async () => {
  await settled();
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('workout-tracker');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('state')) { db.close(); resolve(null); return; }
      const get = db.transaction('state').objectStore('state').get('current');
      get.onsuccess = () => { db.close(); resolve(get.result ?? null); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  }));
};

const tab = async (id) => {
  await page.tap(`[data-tab=${id}]`);
  await waitKey(id);
};

/** Switch the Progress tab to one of its four views. */
const progressView = async (id) => {
  await page.tap(`[data-seg=view] [data-value=${id}]`);
  await page.waitFor((v) => Boolean(document.querySelector(`.view-${v}`)), id, { timeout: 5000, what: `the ${id} view of Progress` });
};

/** Choose one of a named row of choices, and wait until it is the one that is on. */
const choose = async (name, value) => {
  await page.tap(`[data-seg=${name}] [data-value="${value}"]`);
  await page.waitFor((seg, v) => document.querySelector(`[data-seg=${seg}] .segment.is-on`)?.dataset.value === v, name, value, { timeout: 5000, what: `${name} to be ${value}` });
};

const toastText = (text) => page.waitFor((t) => [...document.querySelectorAll('.toast')].some((el) => el.textContent === t), text, { timeout: 5000, what: `the "${text}" message` });

/** Wait for a sheet to open, and return its name. */
const sheetOpen = () => page.waitFor(() => { const el = document.querySelector('.sheet-backdrop.is-open .sheet'); return el ? el.getAttribute('aria-label') : null; }, { timeout: 5000, what: 'a sheet to open' });
const sheetsGone = () => page.waitFor(() => !document.querySelector('.sheet-backdrop'), { timeout: 5000, what: 'the sheet to close' });

/** The value shown on the right of a settings row. */
const rowValue = (title) => page.evaluate((t) => {
  const row = [...document.querySelectorAll('.row')].find((el) => el.querySelector('.row-title')?.textContent === t);
  return row ? (row.querySelector('.row-value')?.textContent ?? '') : null;
}, title);

/**
 * Wait for the screen to stop moving. The rest bar is left out: it moves for as long as the rest lasts.
 *
 * An animation that has finished is waited for as well, until the browser has let go of it. A browser
 * with no window draws only now and then, and between two draws a screen that has finished sliding in
 * is still measured where its last drawn frame left it, a pixel short of its place.
 */
const still = () => page.waitFor(
  () => document.getAnimations().every((a) => a.effect?.getComputedTiming().iterations === Infinity || a.effect?.target?.classList?.contains('rest-fill')),
  { timeout: 5000, what: 'the screen to stop moving' },
);

const shot = async (name) => {
  if (!shots) return;
  await still();
  shotNo += 1;
  // A passing note ("Backup restored") sits over the screen for two seconds. The pictures are
  // of the screens, so it is left out of them; nothing about the run itself changes.
  const notes = (visibility) => page.evaluate((value) => { const el = document.getElementById('toasts'); if (el) el.style.visibility = value; }, visibility);
  await notes('hidden');
  try {
    await page.screenshot(join(shots, `${String(shotNo).padStart(2, '0')}-${name}.png`));
  } finally {
    await notes('');
  }
};

/**
 * Checks every screen has to pass on a phone: nothing wider than the screen,
 * every control at least 44 by 44, every text field at 16 px or more (smaller
 * makes iOS zoom the page when the keypad opens).
 */
const audit = async (name) => {
  await still();
  const found = await page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    const label = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28)}"`;
    const shown = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
    if (document.documentElement.scrollWidth > vw) out.push(`the page is ${document.documentElement.scrollWidth}px wide`);
    const main = document.getElementById('screen');
    if (main && main.scrollWidth > main.clientWidth + 1) out.push(`the screen scrolls sideways (${main.scrollWidth}px in ${main.clientWidth}px)`);
    for (const el of document.querySelectorAll('#app *, .sheet *')) {
      // A row that is made to slide sideways (the days of a program, the muscle groups of the library) holds more than fits: that is what it is for.
      if (!shown(el) || el.closest('.sr-only') || el.closest('svg') || el.closest('.filters, .daytabs')) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 0.5 || r.left < -0.5) out.push(`${label(el)} runs off the side (${Math.round(r.left)} to ${Math.round(r.right)})`);
    }
    // While a sheet is up, what is behind it has stepped back a little and cannot be reached: only the sheet's own controls are measured then.
    const sheetUp = Boolean(document.querySelector('.sheet-backdrop.is-open'));
    for (const el of document.querySelectorAll('button, a[href], select, label.switch, label.is-button, label.btn, input:not(.sr-only):not([type=checkbox]):not([type=file])')) {
      if (!shown(el) || (sheetUp && !el.closest('.sheet'))) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.push(`${label(el)} is ${Math.round(r.width)} by ${Math.round(r.height)}`);
    }
    for (const el of document.querySelectorAll('input:not(.sr-only):not([type=checkbox]):not([type=file]), select, textarea')) {
      if (shown(el) && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`${label(el)} has ${getComputedStyle(el).fontSize} text`);
    }
    return [...new Set(out)];
  });
  // A control a few pixels small should not stop the run: the findings are gathered and fail the last step together.
  for (const finding of found) auditFindings.push(`${name}: ${finding}`);
  await shot(name);
};

/** Tick every set still open, one tap each, following the app from exercise to exercise. */
const tickEverything = async ({ stopAfterExercise = Infinity } = {}) => {
  for (;;) {
    const next = await page.evaluate(() => {
      const button = document.querySelector('.ex.is-open .check:not(.is-done)');
      return button ? { index: Number(document.querySelector('.ex.is-open').dataset.index), set: Number(button.closest('.set').dataset.set) } : null;
    });
    if (!next || next.index > stopAfterExercise) return;
    await page.tap(`.ex.is-open[data-index="${next.index}"] .set[data-set="${next.set}"] .check`);
    await page.waitFor((i, s) => {
      const button = document.querySelector(`.ex.is-open[data-index="${i}"] .set[data-set="${s}"] .check`);
      return !button || button.classList.contains('is-done');
    }, next.index, next.set, { timeout: 5000, what: `set ${next.set + 1} of exercise ${next.index + 1} to be ticked` });
  }
};

const openExercise = async (index) => {
  await page.tap(`.ex.is-closed[data-index="${index}"] .ex-row`);
  await page.waitFor((i) => document.querySelector('.ex.is-open')?.dataset.index === String(i), index, { timeout: 5000, what: `exercise ${index + 1} to open` });
};

/** Type a number into a field the way the keypad does: tap it, type, press Done. */
const typeInto = async (selector, text) => {
  await page.tap(selector);
  await page.waitFor((sel) => document.activeElement === document.querySelector(sel), selector, { timeout: 4000, what: `${selector} to take focus` });
  await sleep(120);
  await page.type(text);
  await page.press('Enter');
  await page.waitFor(() => !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || ''), { timeout: 4000, what: 'the keypad to close' });
};

/**
 * A finger dragged across something: down at one point, through to another in steps, and up
 * (unless it is to be held there). The points are in CSS pixels of the page.
 */
const drag = (selector, from, to, { steps = 8, pause = 16, release = true } = {}) => page.evaluate(async (sel, a, b, count, wait, up) => {
  const el = document.querySelector(sel);
  const fire = (type, x, y) => el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0,
  }));
  fire('pointerdown', a.x, a.y);
  for (let i = 1; i <= count; i++) {
    await new Promise((done) => setTimeout(done, wait));
    fire('pointermove', a.x + ((b.x - a.x) * i) / count, a.y + ((b.y - a.y) * i) / count);
  }
  if (up) fire('pointerup', b.x, b.y);
  return true;
}, selector, from, to, steps, pause, release);

/** The finger of a drag that was held lifts. */
const lift = (selector, at) => page.evaluate((sel, p) => {
  document.querySelector(sel).dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: p.x, clientY: p.y }));
  return true;
}, selector, at);

/** A stored session reduced to what the engine decided, without its times. */
const decided = (session) => session.entries.map((entry) => ({
  exercise: entry.exerciseId,
  sets: entry.sets.map((set) => `${set.weight}x${set.reps}`).join(' '),
  outcome: entry.outcome,
  nextTarget: entry.nextTarget,
  repGoal: entry.repGoal ?? null,
}));

/**
 * Weeks of training built with the app's own session code, ending yesterday.
 * The lifter picks a sensible first weight, adds a rep to every set each time
 * until the goal is met, and has an off day now and then, so weights go up,
 * records fall and a few sessions miss.
 */
function buildHistory(nowMs, weeks = 8) {
  const doc = defaultDoc();
  doc.setupComplete = true;
  const firstWeight = { barbell: 95, smith: 98, cable: 50, landmine: 25 };
  let days = [];
  for (let back = weeks * 7; back >= 1; back--) {
    const day = new Date(nowMs);
    day.setHours(18, 0, 0, 0);
    day.setDate(day.getDate() - back);
    if (doc.settings.trainingDays.includes(day.getDay())) days.push(day.getTime());
  }
  days = days.filter((_, i) => i % 7 !== 5); // a missed day now and then
  while (days.length % 4 !== 3) days.shift(); // so the next workout is a fourth one since the last backup
  days.forEach((startMs, n) => {
    S.startSession(doc, iso(startMs));
    let t = startMs;
    doc.activeSession.entries.forEach((entry, ei) => {
      const { lo, hi } = entry.prescribed;
      const view = S.entryView(doc, entry);
      const first = !view.bodyweight && view.record?.target == null;
      if (first) S.setWeight(doc, ei, 0, firstWeight[view.exercise.load]);
      const step = S.entryView(doc, entry).step;
      const goal = view.bodyweight || step.atMax || step.stepTooLarge ? hi + 2 : step.repGoal;
      const prefilled = entry.sets.map((set) => set.reps);
      entry.sets.forEach((_, si) => {
        let reps = first ? hi - 2 : Math.min(goal, prefilled[si] + 1);
        // An off day now and then: the last set falls well short.
        if (n % 5 === 3 && si === entry.sets.length - 1) reps = Math.max(1, lo - 2);
        S.setReps(doc, ei, si, reps);
        t += 150000;
        S.toggleSet(doc, ei, si, t);
      });
    });
    S.finishSession(doc, iso(t + 60000));
  });
  return clone(doc);
}

const backupFile = async (name, value) => {
  const file = join(work, name);
  await writeFile(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  return file;
};

/* ---------------------------- the run ---------------------------- */

describe('The app in a phone-sized browser', { concurrency: false }, () => {
  before(async () => {
    work = await mkdtemp(join(tmpdir(), 'workout-ui-files-'));
    if (process.env.UI_SHOTS) {
      shots = process.env.UI_SHOTS;
      await mkdir(shots, { recursive: true });
    }
    server = await startServer({ port: 0, base: BASE, offline: true });
    port = server.port;
    origin = new URL(server.url).origin;
    appUrl = server.url;
    browser = await launch();
    page = browser.page;
    console.log(`Browser: ${browser.engine}, as a ${PHONE.width} by ${PHONE.height} phone at scale ${PHONE.scale} with touch`);
    // Start as a phone that never opened the app.
    await browser.forget(origin);
    await page.media({ reduce: false, scheme: 'light' });
    await browser.saveDownloadsTo(work);
  });

  after(async () => {
    // If the run stopped early, the layout findings so far are still worth reading.
    if (auditFindings.length && !auditsReported) console.log(`Layout findings so far:\n  ${auditFindings.join('\n  ')}`);
    if (browser) await browser.close();
    if (server) await server.stop().catch(() => {});
    if (work) await rm(work, { recursive: true, force: true }).catch(() => {});
  });

  step('first run: the app opens from a sub-path at phone size', async () => {
    await page.goto(appUrl);
    await waitKey('setup-welcome');
    assert.deepEqual(
      // Playwright's WebKit takes touches but reports no touch points, so either sign of a touch screen will do.
      await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, scale: window.devicePixelRatio, touch: navigator.maxTouchPoints > 0 || 'ontouchstart' in window })),
      { width: PHONE.width, height: PHONE.height, scale: PHONE.scale, touch: true },
    );
    assert.equal(await page.text('.welcome-title'), 'Your Training Log');
    assert.equal(await page.evaluate(() => document.title), 'Workout');
    // Green, and the green barbell, until something else is chosen.
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tint), 'green');
    assert.equal(await page.evaluate(() => document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')), 'icons/app-barbell-green.png');
    await audit('welcome');

    // In a browser, the first screen says to add the app to the Home Screen first, and shows how.
    assert.equal(await page.text('.welcome .banner-title'), 'Add to Home Screen First');
    await page.tap('.welcome [data-action=install]');
    await waitKey('install');
    assert.equal(await page.text('.install-title'), 'Add to Home Screen');
    assert.equal(await page.count('.howto-step'), 3);
    await audit('install-from-welcome');
    await page.tap('[data-action=install-done]');
    await waitKey('setup-welcome');
  });

  step('first-run setup: Overall, Focus or a program of one\u2019s own, then equipment, cable stack, dumbbells, the week', async () => {
    await page.tap('[data-action=setup-next]');
    const title = (text) => page.waitFor((t) => document.querySelector('.setup-head .title')?.textContent === t, text, { timeout: 5000, what: `the "${text}" step` });

    // Straight after Get Started: which program this phone follows. Overall, unless Focus is chosen.
    await title('What Are You Training For?');
    await waitKey('setup-profile');
    const chosen = () => page.evaluate(() => [...document.querySelectorAll('.choice[data-profile]')].map((el) => `${el.dataset.profile}:${el.getAttribute('aria-checked')}`));
    assert.deepEqual(await chosen(), ['overall:true', 'focus:false']);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.choice-name')].map((el) => el.textContent)), ['Overall', 'Focus', 'Build Your Own']);
    assert.equal(await page.text('.choice[data-profile=focus] .choice-about'), PROGRAMS.focus.about);
    assert.equal(await page.text('.choice[data-profile=focus] .choice-days'), 'Glutes A \u00b7 Upper \u00b7 Glutes B \u00b7 Glutes C');
    assert.equal(await page.text('.choice[data-profile=overall] .choice-sets'), '4 days \u00b7 62 sets a week');
    assert.equal(await page.text('.choice[data-profile=focus] .choice-sets'), '4 days \u00b7 54 sets a week');
    await audit('setup-profile');
    await page.tap('.choice[data-profile=focus]');
    await page.waitFor(() => document.querySelector('.choice.is-on')?.dataset.profile === 'focus');
    assert.deepEqual(await chosen(), ['overall:false', 'focus:true']);
    assert.equal((await stored()).settings.profile, 'focus');
    await shot('setup-profile-focus');
    // The rest of this run follows Overall, the program of the brief.
    await page.tap('.choice[data-profile=overall]');
    await page.waitFor(() => document.querySelector('.choice.is-on')?.dataset.profile === 'overall');
    assert.equal((await stored()).settings.profile, 'overall');

    // The third choice is to build one. It can be done here, before anything else is set up.
    assert.equal(await page.text('[data-action=new-program] .choice-name'), 'Build Your Own');
    await page.tap('[data-action=new-program]');
    assert.equal(await sheetOpen(), 'New Program');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sheet .row-title')].map((el) => el.textContent)), ['Start Empty', 'Copy Overall', 'Copy Focus']);
    await audit('new-program');
    await page.tap('.sheet [data-action=draft-empty]');
    await waitKey('builder');
    assert.equal(await page.text('.navbar-name'), 'New Program');
    assert.equal(await page.count('.tabbar'), 0, 'there is no tab bar until set-up is finished');
    assert.deepEqual((await stored()).draft, { id: null, name: '', days: [{ id: null, name: '', slots: [] }], day: 0 });
    await audit('builder-empty');
    // It cannot be saved without a name, or with a day that holds nothing.
    await page.tap('[data-action=save-program]');
    await toastText('Give the program a name');
    await typeInto('[data-field="program-name"]', 'Two Lifts');
    await page.tap('[data-action=save-program]');
    // With one day there is no day to remove, so that way out is not offered.
    await toastText('Add an exercise to Day 1');
    // Exercises come from the library, a tap each, and a tray says what the day now holds.
    await page.tap('[data-action=add-exercises]');
    await waitKey('library-pick');
    assert.equal(await page.text('.navbar-name'), 'Add to Day 1');
    assert.equal(await page.count('.tile-card'), Object.keys(EXERCISES).length);
    assert.equal(await page.text('.tray-title'), 'Day 1 \u00b7 0 exercises');
    for (const id of ['goblet-squat', 'push-up']) {
      await page.tap(`.tile-card[data-exercise="${id}"] [data-action=toggle-exercise]`);
      await page.waitFor((x) => document.querySelector(`.tile-card[data-exercise="${x}"]`).classList.contains('is-added'), id);
    }
    assert.equal(await page.text('.tray-title'), 'Day 1 \u00b7 2 exercises');
    assert.equal(await page.text('.tray-sub'), 'Goblet Squat, Push-Up');
    await audit('library-pick');
    await page.tap('[data-action=library-done]');
    await waitKey('builder');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.track')].map((el) => el.dataset.exercise)), ['goblet-squat', 'push-up']);
    await audit('builder-day');
    // Saved here, it is the program this phone follows.
    await page.tap('[data-action=save-program]');
    await waitKey('setup-profile');
    await toastText('Two Lifts saved');
    assert.deepEqual(await chosen(), ['overall:false', 'focus:false', 'my1:true']);
    let built = await stored();
    assert.equal(built.settings.profile, 'my1');
    assert.equal(built.draft, null);
    assert.deepEqual(built.programs, [{ id: 'my1', name: 'Two Lifts', days: [{ id: 'my1-1', name: 'Day 1', slots: [defaultSlot('goblet-squat'), defaultSlot('push-up')] }] }]);
    assert.equal(await page.text('.choice[data-profile=my1] .choice-sets'), '1 day \u00b7 6 sets a week');
    await audit('setup-profile-own');
    // The rest of this run follows Overall. A program of one's own can be deleted once it is not the one followed.
    await page.tap('.choice[data-profile=overall]');
    await page.waitFor(() => document.querySelector('.choice.is-on')?.dataset.profile === 'overall');
    await page.tap('[data-action=edit-program]');
    await waitKey('builder');
    assert.equal(await page.text('.navbar-name'), 'Edit Program');
    await page.tap('[data-action=delete-program]');
    assert.equal(await sheetOpen(), 'Delete Two Lifts?');
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('setup-profile');
    await toastText('Two Lifts deleted');
    built = await stored();
    assert.deepEqual([built.programs, built.draft, built.settings.profile], [[], null, 'overall']);
    assert.deepEqual(await chosen(), ['overall:true', 'focus:false']);
    await page.tap('[data-action=setup-next]');

    const notes = () => page.evaluate(() => [...document.querySelectorAll('.note')].map((el) => el.textContent));
    const note = (text) => page.waitFor((t) => [...document.querySelectorAll('.note')].some((el) => el.textContent === t), text, { timeout: 5000, what: `the note "${text}"` });

    await title('Bars and Plates');
    assert.equal(await page.evaluate(() => document.querySelector('input[aria-label="Barbell weight in pounds"]').value), '45');
    assert.equal(await page.evaluate(() => document.querySelector('input[aria-label="Smith bar weight in pounds"]').value), '48');
    assert.ok((await notes()).includes('Barbell: 45 to 245 lb, smallest step 10 lb.'));
    assert.ok((await notes()).includes('Smith machine: 48 to 248 lb, smallest step 10 lb.'));
    // Adding a pair of 2.5 lb plates halves the step; taking it away again puts it back.
    await page.tap('button[aria-label="More pairs of 2.5 pound plates"]');
    await note('Barbell: 45 to 250 lb, smallest step 5 lb.');
    await page.tap('button[aria-label="Fewer pairs of 2.5 pound plates"]');
    await note('Barbell: 45 to 245 lb, smallest step 10 lb.');
    await audit('setup-bars');
    await page.tap('[data-action=setup-next]');

    await title('Cable Stack');
    assert.ok((await notes()).includes('Cable: 10 to 225 lb, smallest step 5 lb.'));
    await audit('setup-cable');
    // Back and forward again keeps what was entered.
    await page.tap('[data-action=setup-back]');
    await title('Bars and Plates');
    await page.tap('[data-action=setup-next]');
    await title('Cable Stack');
    await page.tap('[data-action=setup-next]');

    // Filled in for a pair of Bowflex SelectTech 552: fifteen settings, 5 to 52.5 lb.
    await title('Dumbbells');
    assert.match(await page.text('.setup-head .lead'), /^Filled in for a pair of Bowflex SelectTech 552 dumbbells\./);
    assert.equal(await page.text('.preset-name'), 'Bowflex SelectTech 552');
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('.chip.is-removable')].map((el) => el.textContent)),
      defaultDoc().settings.dumbbells.map((w) => `${fmtWeight(w)} lb`),
    );
    assert.equal(await page.count('.chip.is-removable'), 15);
    assert.ok((await notes()).includes('The 15 settings of a pair of Bowflex SelectTech 552 dumbbells, 5 to 52.5 lb each.'));
    assert.equal(await page.count('[data-action=use-preset]'), 0, 'the preset is not offered while it is the list');
    await audit('setup-dumbbells');
    await page.tap('[data-action=setup-next]');

    await title('Your Week');
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('.daychip.is-on')].map((el) => el.getAttribute('aria-label'))),
      ['Monday', 'Tuesday', 'Thursday', 'Friday'],
    );
    await audit('setup-week');
    await page.tap('[data-action=setup-next]');

    await waitKey('today');
    const doc = await stored();
    assert.equal(doc.setupComplete, true);
    assert.deepEqual(doc.settings, defaultDoc().settings);
  });

  step('Today: the next workout, its length, this week, and the rest-day state', async () => {
    const fresh = defaultDoc();
    assert.equal(await page.text('.next-name'), 'Upper A');
    assert.equal(await page.text('.next-meta'), `6 exercises \u00b7 about ${fmtMinutes(S.dayEstimateMinutes(fresh, DAYS[0]))}`);
    assert.equal(await page.count('.next-item'), 6);
    assert.equal(await page.text('.week-num'), '0');
    assert.equal(await page.text('.week-count'), '0 of 4 sessions');

    const today = WEEKDAYS_LONG[new Date().getDay()];
    const training = fresh.settings.trainingDays.includes(new Date().getDay());
    const label = () => page.text('.next .card-label');
    assert.equal(await label(), training ? 'Today\u2019s Workout' : 'Rest Day');
    await audit('today');

    // Flip today in Settings: a training day becomes a rest day, and the other way round.
    await tab('settings');
    await page.tap(`.daychip[aria-label="${today}"]`);
    await tab('today');
    assert.equal(await label(), training ? 'Rest Day' : 'Today\u2019s Workout');
    assert.equal(await page.text('[data-action=start]'), training ? 'Start Anyway' : 'Start Workout');
    if (training) assert.match(await page.text('.next-aside'), /^Your next training day is .+\. This is next in the rotation\.$/);
    await shot('today-other-state');
    await tab('settings');
    await page.tap(`.daychip[aria-label="${today}"]`);
    await tab('today');
    assert.equal(await label(), training ? 'Today\u2019s Workout' : 'Rest Day');
    assert.deepEqual((await stored()).settings.trainingDays, fresh.settings.trainingDays);
  });

  /* The first workout, done by hand in the browser and again here in Node. */
  const expected = defaultDoc();
  expected.setupComplete = true;

  step('a workout: steppers, a typed number, one tap per set, and the rest timer', async () => {
    await page.tap('[data-action=start]');
    await waitKey('workout');
    S.startSession(expected, iso(Date.now()));
    assert.equal(await page.text('.ex.is-open .ex-name'), 'Barbell Bench Press');
    assert.match(await page.text('.navbar-sub'), /^0:\d\d \u00b7 0 of 12 sets$/);
    assert.equal(await page.count('.ex'), 6);
    // The open exercise is a card; the five after it are one quiet list.
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ex-list > *')].map((el) => (el.matches('.ex.is-open') ? 'open' : `${el.querySelectorAll('.ex.is-closed').length} closed`))), ['open', '5 closed']);
    // Every set has both steppers and its button; the one to do next is marked.
    const current = () => page.evaluate(() => [...document.querySelectorAll('.ex.is-open .set')].map((el) => (el.classList.contains('is-current') ? 'next' : el.classList.contains('is-done') ? 'done' : 'later')).join(' '));
    assert.equal(await current(), 'next later');
    assert.equal(await page.count('.ex.is-open .set .stepper'), 4);
    assert.equal(await page.count('.ex.is-open .set .check'), 2);
    await audit('workout-start');

    const field = (what, set) => page.evaluate((w, n) => document.querySelector(`.ex.is-open input[aria-label="${w} for set ${n}"]`).value, what, set);
    const fieldIs = (what, set, value) => page.waitFor((w, n, v) => document.querySelector(`.ex.is-open input[aria-label="${w} for set ${n}"]`).value === v, what, set, value, { timeout: 4000, what: `${what} for set ${set} to read ${value}` });

    // Two taps on plus: 45 to 55 to 65 lb, and the set still to come follows.
    assert.equal(await field('weight', 1), '45');
    await page.tap('.ex.is-open button[aria-label="More weight for set 1"]');
    await fieldIs('weight', 1, '55');
    await page.tap('.ex.is-open button[aria-label="More weight for set 1"]');
    await fieldIs('weight', 1, '65');
    S.setWeight(expected, 0, 0, 55);
    S.setWeight(expected, 0, 0, 65);
    assert.equal(await field('weight', 2), '65');
    assert.match(await page.text('.ex.is-open .facts'), /65 lb \u00b7 10 per side/);

    // Typing replaces the number that was there.
    assert.equal(await field('reps', 1), '12');
    const reps1 = '.ex.is-open input[aria-label="reps for set 1"]';
    await typeInto(reps1, '10');
    assert.equal(await field('reps', 1), '10');
    S.setReps(expected, 0, 0, 10);

    // It still does when the browser has let go of the selection before the first digit arrives, as a phone may.
    const caret = (at) => page.evaluate((sel, where) => { const el = document.querySelector(sel); const i = where === 'end' ? el.value.length : where; el.setSelectionRange(i, i); }, reps1, at);
    const selected = () => page.evaluate((sel) => { const el = document.querySelector(sel); return el.selectionEnd - el.selectionStart; }, reps1);
    const focused = () => page.waitFor((sel) => document.activeElement === document.querySelector(sel), reps1, { timeout: 4000, what: 'the reps field to take focus' });
    const done = async () => {
      await page.press('Enter');
      await page.waitFor(() => !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || ''), { timeout: 4000, what: 'the keypad to close' });
    };
    const logged = () => page.evaluate(() => window.__app.doc.activeSession.entries[0].sets[0].reps);
    await page.tap(reps1);
    await focused();
    await sleep(500);
    assert.equal(await selected(), 2, 'the whole number is still selected half a second after the tap');
    await caret(1);
    await page.type('9');
    await fieldIs('reps', 1, '9');
    // A single digit put there that way is still taken when the keypad closes.
    await done();
    assert.equal(await field('reps', 1), '9');
    assert.equal(await logged(), 9);
    S.setReps(expected, 0, 0, 9);

    // A second tap on the field places the caret, and from there it edits as usual.
    await page.tap(reps1);
    await focused();
    await page.type('1');
    await fieldIs('reps', 1, '1');
    await page.tap(reps1);
    await sleep(200);
    assert.equal(await selected(), 0, 'a second tap does not select the number again');
    await caret('end');
    await page.type('0');
    await fieldIs('reps', 1, '10');
    await done();
    assert.equal(await field('reps', 1), '10');
    assert.equal(await logged(), 10);
    S.setReps(expected, 0, 0, 10);

    // Tick set 1: the rest timer starts from the exercise's rest, 2:30.
    await page.tap('.ex.is-open .set[data-set="0"] .check');
    S.toggleSet(expected, 0, 0, Date.now());
    await page.waitFor(() => document.getElementById('rest-time'));
    const seconds = async () => { const [m, s] = (await page.text('#rest-time')).split(':').map(Number); return m * 60 + s; };
    const first = await seconds();
    assert.ok(first <= 150 && first >= 146, `rest shows ${first} s`);
    assert.equal(await page.text('.rest-label'), 'Rest \u00b7 Barbell Bench Press');
    assert.match(await page.text('.navbar-sub'), /1 of 12 sets$/);
    assert.equal(await current(), 'done next');
    await audit('workout-resting');

    // Add 30 seconds, then skip.
    await page.tap('[data-action=rest-add]');
    await page.waitFor(() => { const [m, s] = document.getElementById('rest-time').textContent.split(':').map(Number); return m * 60 + s > 170; });
    await page.tap('[data-action=rest-skip]');
    await page.waitFor(() => !document.querySelector('.rest'));

    // The second set was prefilled at 12; after 10 reps on the first it follows down. Two taps bring it back.
    assert.equal(await field('reps', 2), '10');
    await page.tap('.ex.is-open button[aria-label="More reps for set 2"]');
    await fieldIs('reps', 2, '11');
    await page.tap('.ex.is-open button[aria-label="More reps for set 2"]');
    await fieldIs('reps', 2, '12');
    S.setReps(expected, 0, 1, 11);
    S.setReps(expected, 0, 1, 12);

    // Ticking the last set of an exercise opens the next one, just under the title bar.
    await page.tap('.ex.is-open .set[data-set="1"] .check');
    S.toggleSet(expected, 0, 1, Date.now());
    await page.waitFor(() => document.querySelector('.ex.is-open')?.dataset.index === '1');
    assert.equal(await page.text('.ex.is-open .ex-name'), 'Seated Cable Row');
    await page.waitFor(() => {
      const main = document.getElementById('screen');
      const gap = main.querySelector('.ex.is-open').getBoundingClientRect().top - document.querySelector('.navbar').getBoundingClientRect().bottom;
      return Math.abs(gap - 12) <= 2;
    }, { timeout: 4000, what: 'the next exercise to sit just under the title bar' });
    assert.equal(await page.text('.ex.is-closed[data-index="0"] .ex-row-sub'), '65 lb \u00d7 10, 12');
    assert.equal(await page.text('.ex.is-open .fineprint'), 'At 2:1, a single handle feels like roughly half the selected weight.');

    // The cues open and close.
    await page.tap('.ex.is-open .cues-toggle');
    await page.waitFor(() => document.querySelectorAll('.ex.is-open .cues-list li').length >= 2);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ex.is-open .cues-list li')].map((el) => el.textContent)), EXERCISES['seated-cable-row'].cues);
    await audit('workout-cues');
    await page.tap('.ex.is-open .cues-toggle');
    await page.waitFor(() => !document.querySelector('.ex.is-open .cues-list'));

    // How the lift moves is drawn beside how it is set up, for the exercise that is open and no other.
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open .form-setup strong').textContent), 'Setup');
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open .form-setup').lastChild.textContent), EXERCISES['seated-cable-row'].setup);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#screen svg.form')].map((el) => el.dataset.form)), ['seated-cable-row']);
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open svg.form').getAttribute('aria-label')), 'How the Seated Cable Row moves');
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open [data-action=replay]').getAttribute('aria-label')), 'Play the Seated Cable Row again');

    // The rest timer runs out: "Go", then it is cleared with a tap.
    await page.evaluate(() => {
      const ahead = window.__app.doc.activeSession.rest.endsAt - Date.now() + 400;
      window.__app.now = () => Date.now() + ahead;
    });
    await page.waitFor(() => document.querySelector('.rest.is-over'), { timeout: 4000, what: 'the rest to end' });
    assert.equal(await page.text('#rest-time'), 'Go');
    assert.equal(await page.text('.rest-label'), 'Rest is over');
    await audit('workout-rest-over');
    await page.tap('[data-action=rest-dismiss]');
    await page.waitFor(() => !document.querySelector('.rest'));
    await page.evaluate(() => { window.__app.now = () => Date.now(); });

    // Add a set, then take it away again.
    await page.tap('.ex.is-open [data-action=add-set]');
    await page.waitFor(() => document.querySelectorAll('.ex.is-open .set').length === 3);
    await audit('workout-extra-set');
    await page.tap('.ex.is-open [data-action=remove-set]');
    await page.waitFor(() => document.querySelectorAll('.ex.is-open .set').length === 2);

    // Exercises 2 and 3, one tap per set.
    await tickEverything({ stopAfterExercise: 2 });
    for (const ei of [1, 2]) expected.activeSession.entries[ei].sets.forEach((_, si) => S.toggleSet(expected, ei, si, Date.now()));
    assert.match(await page.text('.navbar-sub'), /6 of 12 sets$/);
  });

  step('resume: a workout in progress survives a reload, and waits behind Resume', async () => {
    const before = await stored();
    assert.equal(before.activeSession.entries.flatMap((entry) => entry.sets).filter((set) => set.doneAt).length, 6);
    await page.reload();
    await waitKey('workout');
    assert.deepEqual(await stored(), before);
    assert.match(await page.text('.navbar-sub'), /6 of 12 sets$/);
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open').dataset.index), '3');
    assert.equal(await page.count('.rest'), 1, 'the rest timer is still running after the reload');

    await page.tap('[data-action=back]');
    await waitKey('today');
    assert.equal(await page.text('.next .card-label'), 'In Progress');
    assert.equal(await page.text('.next-meta'), '6 of 12 sets done');
    assert.equal(await page.count('.tab-dot'), 1);
    await audit('today-in-progress');
    await page.tap('[data-action=resume]');
    await waitKey('workout');
  });

  step('swap: dumbbell alternates wait for dumbbells, a started exercise stays, and a swap is kept', async () => {
    // Cable Curl's alternate is a dumbbell exercise. With the dumbbells that come filled in, it can be used.
    await openExercise(5);
    await page.tap('.ex.is-open [data-action=swap]');
    assert.equal(await sheetOpen(), 'Swap Exercise');
    assert.equal(await page.text('.sheet .swap-name'), EXERCISES['db-curl'].name);
    assert.match(await page.text('.sheet .sheet-text'), /^It keeps its own weights and progress\./);
    assert.equal(await page.evaluate(() => document.querySelector('.sheet [data-action=confirm]').disabled), false);
    await page.tap('.sheet .btn-quiet');
    await sheetsGone();

    // With no dumbbells listed, it has to wait.
    const dumbbells = (list) => page.evaluate((weights) => { window.__app.update((doc) => { doc.settings.dumbbells = weights; }); }, list);
    await dumbbells([]);
    await page.tap('.ex.is-open [data-action=swap]');
    await sheetOpen();
    assert.equal(await page.text('.sheet .sheet-text'), 'List your dumbbell weights in Settings to use this exercise.');
    assert.equal(await page.evaluate(() => document.querySelector('.sheet [data-action=confirm]').disabled), true);
    await audit('workout-swap-sheet');
    await page.tap('.sheet .btn-quiet');
    await sheetsGone();
    await dumbbells(defaultDoc().settings.dumbbells);

    // Bench Press already has sets ticked.
    await openExercise(0);
    await page.tap('.ex.is-open [data-action=swap]');
    await sheetOpen();
    assert.match(await page.text('.sheet .sheet-text'), /already logged a set/);
    assert.equal(await page.evaluate(() => document.querySelector('.sheet [data-action=confirm]').disabled), true);
    await page.tap('.sheet .btn-quiet');
    await sheetsGone();

    // Lat Pulldown to Pull-Up: a bodyweight exercise, so reps only.
    await openExercise(3);
    assert.equal(await page.text('.ex.is-open .ex-name'), 'Lat Pulldown');
    await page.tap('.ex.is-open [data-action=swap]');
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText(`Now doing ${EXERCISES['pull-up'].name}`);
    await sheetsGone();
    // The card now draws the pull-up, and plays it from the start although the sheet had been showing it.
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open svg.form').dataset.form), 'pull-up');
    await page.waitFor((rest) => {
      const svg = document.querySelector('.ex.is-open svg.form');
      return [...svg.children].map((el) => el.getAttribute('d') || `${el.getAttribute('cx')} ${el.getAttribute('cy')}`).join('|') !== rest;
    }, formParts('pull-up', 0).map((p) => p.d || `${p.cx} ${p.cy}`).join('|'), { timeout: 4000, what: 'the drawing of the lift swapped in to move' });
    assert.equal(S.swapSlot(expected, 'upper-a', 3), true);
    assert.equal(await page.text('.ex.is-open .ex-name'), EXERCISES['pull-up'].name);
    assert.equal(await page.count('.ex.is-open .set-bw'), 2);
    assert.equal(await page.count('.ex.is-open input[aria-label^="weight for set"]'), 0);
    assert.deepEqual((await stored()).slotOverrides, { 'upper-a:3': 'pull-up' });
    await audit('workout-bodyweight');
  });

  step('summary: duration, sets, outcomes and next targets, as the engine decides them', async () => {
    await tickEverything();
    for (const ei of [3, 4, 5]) expected.activeSession.entries[ei].sets.forEach((_, si) => S.toggleSet(expected, ei, si, Date.now()));
    assert.match(await page.text('.navbar-sub'), /12 of 12 sets$/);
    assert.equal(await page.count('.rest'), 0, 'no rest timer after the last set');
    await audit('workout-all-done');

    await page.tap('[data-action=finish]');
    await waitKey('summary-');
    const logged = S.finishSession(expected, iso(Date.now()));

    assert.equal(await page.text('.hero-title'), 'Upper A Complete');
    const tiles = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.tile')].map((el) => [el.querySelector('.tile-label').textContent, el.querySelector('.tile-value').textContent])));
    assert.equal(tiles.Sets, '12 of 12');
    assert.match(tiles.Duration, /^\d+ min$/);
    assert.equal(tiles.Volume, `${Math.round(S.sessionSummary(expected, logged).volume).toLocaleString('en-US')} lb`);
    assert.match(await page.text('.compare'), /^This is your first Upper A\./);

    // What the browser stored is what the engine decides for the same sets.
    const doc = await stored();
    assert.equal(doc.sessions.length, 1);
    assert.deepEqual(decided(doc.sessions[0]), decided(logged));
    assert.deepEqual(doc.exercises, clone(expected.exercises));
    assert.equal(doc.rotationIndex, 1);
    assert.equal(doc.activeSession, null);

    // And what the screen says is that decision in plain words.
    const rows = await page.evaluate(() => [...document.querySelectorAll('.result')].map((el) => ({
      exercise: el.dataset.exercise, outcome: el.dataset.outcome, next: el.querySelector('.result-next').textContent,
    })));
    assert.deepEqual(rows, logged.entries.map((entry) => ({
      exercise: entry.exerciseId, outcome: entry.outcome, next: outcomeText(entry, EXERCISES[entry.exerciseId]),
    })));
    assert.equal(await page.count('.tabbar'), 0, 'the summary of a workout just finished has no tab bar');
    await audit('summary');

    await page.tap('[data-action=summary-done]');
    await waitKey('today');
    assert.equal(await page.text('.next .card-label'), 'Done for Today');
    assert.equal(await page.text('.next-name'), 'Lower A');
    assert.equal(await page.text('.week-num'), '1');
    await shot('today-done');
  });

  step('dashboard after one workout: the week, each lift, the training load and the records; every chart has a tooltip and a table', async () => {
    await tab('progress');
    const doc = await stored();
    const todayKey = localDateKey(Date.now());
    assert.equal(await page.text('.eyebrow'), '1 workout logged');

    /* Overview: this week, consistency, the workout just done. */
    assert.equal(await page.text('.stat-num'), '1');
    const kpis = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.kpi')].map((el) => [el.querySelector('.kpi-label').textContent, el.querySelector('.kpi-value').textContent])));
    assert.equal(kpis.Sets, '12');
    assert.match(kpis.Time, /^\d+ min$/);
    assert.equal(kpis.Records, '0');
    // One workout is not enough to say anything worth a highlight.
    assert.deepEqual(A.highlights(doc, todayKey, S.allRecords(doc)), []);
    assert.equal(await page.count('[data-highlight]'), 0);

    // Consistency: twelve weeks, this week last.
    const week = S.weekOverview(doc, Date.now());
    assert.equal(week.weeks.length, 12);
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-weeks"] rect.wk')].map((el) => el.getAttribute('class').match(/wk-\d/)[0])),
      week.weeks.map((w) => `wk-${Math.min(w.count, 4)}`),
    );
    await page.tapAt('[data-key="chart-weeks"] svg.plot', 0.98, 0.3);
    await page.waitFor(() => document.querySelector('[data-key="chart-weeks"] .chart.has-tip'));
    assert.equal(await page.text('[data-key="chart-weeks"] .tip'), '1 session\nThis week');
    await shot('progress-week-tip');
    // With no whole week behind it yet, there is no average to show.
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-weeks"] .stat-item')].map((el) => `${el.querySelector('.stat-item-label').textContent}: ${el.querySelector('.stat-item-value').textContent}`)),
      ['Streak: 0 weeks', 'Longest: 0 weeks', 'A Week: \u2013', 'Kept: \u2013'],
    );
    await page.tap('[data-key="chart-weeks"] [data-action=table]');
    await page.waitFor(() => document.querySelectorAll('[data-key="chart-weeks"] table.data tbody tr').length === 12);
    await audit('progress-tables');
    await page.tap('[data-key="chart-weeks"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-weeks"] svg.plot'));
    assert.equal(await page.count('[data-action=open-session]'), 1);
    assert.equal(await page.count('[data-action=all-workouts]'), 0);
    await audit('progress');

    /* Lifts: one lift as a line, and every lift in a list. */
    await progressView('lifts');
    const trend = S.trendSeries(doc, 'bench-press', 'e1rm');
    assert.equal(await page.text('[data-key="chart-trend"] .card-sub'), 'Best estimated 1RM, lb, by session');
    assert.equal(await page.text('[data-key="chart-trend"] .end-label'), fmtWeight(Math.round(trend[0].value)));
    await page.tapAt('[data-key="chart-trend"] svg.plot', 0.5, 0.5);
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] .chart.has-tip'));
    assert.match(await page.text('[data-key="chart-trend"] .tip'), /^\d+(\.\d)? lb\n.+65 lb \u00d7 10, 12$/);
    await shot('progress-trend-tip');
    await choose('measure', 'top');
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] .card-sub').textContent === 'Top-set weight, lb, by session');
    assert.equal(await page.text('[data-key="chart-trend"] .end-label'), '65');
    // Volume: weight x reps over the sets of this lift, 65 x 10 and 65 x 12.
    await choose('measure', 'volume');
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] .card-sub').textContent === 'Volume (weight \u00d7 reps), lb, by session');
    assert.equal(await page.text('[data-key="chart-trend"] .end-label'), fmtNumber(65 * 10 + 65 * 12));
    await page.tap('[data-key="chart-trend"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] table.data'));
    assert.equal(await page.count('[data-key="chart-trend"] table.data tbody tr'), 1);
    await page.tap('[data-key="chart-trend"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] svg.plot'));
    await choose('measure', 'e1rm');
    // A shorter period still takes in today's workout.
    await choose('range', '4w');
    assert.equal(await page.text('[data-key="chart-trend"] .end-label'), fmtWeight(Math.round(trend[0].value)));
    await choose('range', '12w');
    // A bodyweight exercise is charted by reps, with no choice of measure.
    await page.evaluate(() => { const select = document.querySelector('[data-key="chart-trend"] select'); select.value = 'pull-up'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] .card-sub').textContent === 'Most reps in a set, by session');
    assert.equal(await page.count('[data-key="chart-trend"] [data-seg=measure]'), 0);

    // Every lift done, in program order, each new.
    const logged = S.loggedExercises(doc);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.row.lift')].map((el) => `${el.dataset.exercise}: ${el.dataset.status}`)), logged.map((id) => `${id}: new`));
    assert.equal(await page.text('.row.lift .row-sub'), 'One session so far');
    assert.equal(await page.text('.row.lift .lift-value'), `${Math.round(trend[0].value)} lb`);
    assert.equal(await page.count('.row.lift .delta'), 0, 'one session has nothing to be compared with');
    await audit('progress-lifts');

    // A lift's own screen.
    await page.tap('.row.lift[data-exercise="bench-press"]');
    await waitKey('lift-bench-press');
    assert.equal(await page.text('.detail-title'), 'Barbell Bench Press');
    assert.equal(await page.text('.detail-next'), outcomeText(doc.sessions[0].entries[0], EXERCISES['bench-press']));
    const liftTiles = await page.evaluate(() => [...document.querySelectorAll('.tile')].map((el) => `${el.querySelector('.tile-label').textContent}: ${el.querySelector('.tile-value').textContent}`));
    assert.deepEqual(liftTiles, [`Est. 1RM: ${Math.round(trend[0].value)} lb`, `Best: ${Math.round(trend[0].value)} lb`, '12 Weeks: \u2013']);
    assert.equal(await page.text('[data-key="chart-lift"] .end-label'), fmtWeight(Math.round(trend[0].value)));
    const bests = await page.evaluate(() => [...document.querySelectorAll('.section .group')][0].querySelectorAll('.row').length);
    assert.equal(bests, 4);
    assert.equal(await page.count('[data-action=open-session]'), 1);
    assert.equal(await page.count('.tabbar'), 1);
    await audit('lift');
    await page.tap('[data-action=back]');
    await waitKey('progress');

    /* Training: volume like for like, results, sets by muscle group, the weeks. */
    await progressView('training');
    const volume = A.dayVolumeSeries(doc, 'upper-a');
    assert.equal(await page.text('[data-key="chart-volume"] .end-label'), fmtNumber(volume[0].volume));
    await page.tapAt('[data-key="chart-volume"] svg.plot', 0.5, 0.5);
    await page.waitFor(() => document.querySelector('[data-key="chart-volume"] .chart.has-tip'));
    assert.match(await page.text('[data-key="chart-volume"] .tip'), /^[\d,]+ lb\n.+ \u00b7 12 sets \u00b7 \d+ min$/);
    await choose('day', 'lower-a');
    assert.equal(await page.text('[data-key="chart-volume"] .empty-note'), 'No Lower A logged yet.');
    await choose('day', 'upper-a');
    // A first session of every exercise: nothing has had the chance to step up or to miss.
    assert.equal(await page.text('[data-key="chart-outcomes"] .empty-note'), 'Results appear from the second time you do an exercise.');

    // Weekly sets by muscle group, against the plan in the brief.
    const sets = S.weeklyGroupSets(doc, week.weekStart);
    assert.deepEqual(sets.planned, { Chest: 6, Back: 12, Shoulders: 7, Arms: 8, Quads: 8, 'Hamstrings and glutes': 9, Calves: 6, Core: 6 });
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-groups"] .bar-row')].map((row) => `${row.querySelector('.bar-label').textContent}: ${row.querySelector('.bar-value').textContent}`)),
      GROUPS.map((group) => `${group}: ${sets.done[group] || 0} of ${sets.planned[group]}`),
    );
    await page.tapAt('[data-key="chart-groups"] svg.plot', 0.3, 1.5 / 8);
    await page.waitFor(() => document.querySelector('[data-key="chart-groups"] .chart.has-tip'));
    assert.equal(await page.text('[data-key="chart-groups"] .tip'), `${sets.done.Back} of 12 sets\nBack`);
    await page.tap('[data-key="chart-groups"] [data-action=table]');
    await page.waitFor(() => document.querySelectorAll('[data-key="chart-groups"] table.data tbody tr').length === 8);
    await page.tap('[data-key="chart-groups"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-groups"] svg.plot'));

    // The weeks as bars: one so far, drawn paler because the week is not over.
    assert.equal(await page.count('[data-key="chart-load"] .col-bar'), 1);
    assert.equal(await page.count('[data-key="chart-load"] .col-bar.is-part'), 1);
    assert.equal(await page.count('[data-key="chart-load"] .col-stub'), 11);
    await page.tapAt('[data-key="chart-load"] svg.plot', 0.97, 0.5);
    await page.waitFor(() => document.querySelector('[data-key="chart-load"] .chart.has-tip'));
    assert.equal(await page.text('[data-key="chart-load"] .tip'), '12 sets\nThis week so far');
    await choose('load', 'minutes');
    assert.equal(await page.text('[data-key="chart-load"] .card-sub'), 'Minutes trained per week, last 12 weeks');
    await page.tap('[data-key="chart-load"] [data-action=table]');
    await page.waitFor(() => document.querySelectorAll('[data-key="chart-load"] table.data tbody tr').length === 12);
    await page.tap('[data-key="chart-load"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-load"] svg.plot'));
    await choose('load', 'sets');
    await audit('progress-training');

    /* Records: a first session sets none. */
    await progressView('records');
    assert.equal(await page.count('.row-lead.is-star'), 0);
    assert.match(await page.text('.view-records .empty-note'), /^Records appear from the second time you do an exercise/);
    await audit('progress-records-none');

    // The list of workouts opens the workout again.
    await progressView('overview');
    await page.tap('[data-action=open-session]');
    await waitKey('summary-');
    assert.equal(await page.text('.hero-title'), 'Upper A');
    assert.equal(await page.count('.tabbar'), 1);
    await audit('summary-from-history');
    await page.tap('[data-action=back]');
    await waitKey('progress');
  });

  step('program: four days, the plan from the brief, cues for every exercise', async () => {
    await tab('program');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.day')].map((el) => el.dataset.day)), ['upper-a', 'lower-a', 'upper-b', 'lower-b']);
    assert.equal(await page.evaluate(() => document.querySelector('.day .pill.is-on')?.closest('.day').dataset.day), 'lower-a');
    assert.equal(await page.text('.day[data-day="upper-a"] .slot[data-slot="0"] .slot-target'), `${fmtWeight(expected.exercises['bench-press'].target)} lb`);
    assert.equal(await page.text('.day[data-day="upper-a"] .slot[data-slot="3"] .tag'), 'Alternate');
    await audit('program');

    await page.tap('.day[data-day="lower-a"] .slot[data-slot="0"]');
    assert.equal(await sheetOpen(), 'Exercise details');
    const first = EXERCISES[DAYS[1].slots[0].exercise];
    assert.equal(await page.text('.sheet .sheet-title'), first.name);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sheet .cues-list li')].map((el) => el.textContent)), first.cues);
    assert.ok(first.cues.length >= 2 && first.cues.length <= 4);
    await audit('program-sheet');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();
  });

  step('proper form: the drawing of a lift plays when it appears, rests, and plays again at a tap; with less motion it is one still picture', async () => {
    const lift = EXERCISES[DAYS[1].slots[0].exercise];
    const other = EXERCISES[DAYS[1].slots[0].alternate];
    const seen = (where) => page.evaluate((sel) => {
      const svg = document.querySelector(`${sel} svg.form`);
      if (!svg) return null;
      return {
        id: svg.dataset.form, cls: svg.getAttribute('class'), box: svg.getAttribute('viewBox'), label: svg.getAttribute('aria-label'),
        shapes: [...svg.children].map((el) => `${el.tagName}.${el.getAttribute('class')}`),
        numbers: [...svg.children].map((el) => el.getAttribute('d') || `${el.getAttribute('cx')} ${el.getAttribute('cy')}`).join('|'),
        wide: Math.round(svg.getBoundingClientRect().width), high: Math.round(svg.getBoundingClientRect().height),
      };
    }, where);
    const numbersOf = (parts) => parts.map((p) => p.d || `${p.cx} ${p.cy}`).join('|');
    const shapesOf = (parts) => parts.map((p) => `${p.tag}.${p.cls}`);
    const openSheetFor = async () => {
      await page.tap('.day[data-day="lower-a"] .slot[data-slot="0"]');
      assert.equal(await sheetOpen(), 'Exercise details');
    };

    await tab('program');
    await openSheetFor();
    const opened = Date.now();
    const first = await seen('.sheet .form-well');
    assert.equal(first.id, lift.id);
    assert.equal(first.cls, 'form is-moving');
    assert.equal(first.label, `How the ${lift.name} moves`);
    assert.equal(first.box, formBox(lift.id).join(' '));
    assert.deepEqual(first.shapes, shapesOf(formParts(lift.id, 0)));
    assert.ok(first.wide >= 140 && first.high >= 84, `the drawing is ${first.wide} by ${first.high}`);
    // It moves: the same shapes, somewhere else.
    await page.waitFor((start) => {
      const svg = document.querySelector('.sheet .form-well svg.form');
      const now = [...svg.children].map((el) => el.getAttribute('d') || `${el.getAttribute('cx')} ${el.getAttribute('cy')}`).join('|');
      return now !== start;
    }, numbersOf(formParts(lift.id, 0)), { timeout: 4000, what: 'the drawing to start moving' });
    // The alternate is drawn beside its name, so the two can be told apart before a swap.
    assert.equal((await seen('.sheet .swap-figure')).id, other.id);
    assert.equal(await page.evaluate(() => document.querySelector('.sheet [data-action=replay]').getAttribute('aria-label')), `Play the ${lift.name} again`);
    await audit('program-sheet-form');

    // After three repetitions it rests where it began, and stays there.
    const atRest = numbersOf(formParts(lift.id, 0));
    await page.waitFor((rest) => {
      const read = () => [...document.querySelector('.sheet .form-well svg.form').children].map((el) => el.getAttribute('d') || `${el.getAttribute('cx')} ${el.getAttribute('cy')}`).join('|');
      if (read() !== rest) { window.__restedAt = null; return false; }
      window.__restedAt = window.__restedAt || performance.now();
      // Between two repetitions it is at the start for about three quarters of a second. Resting, it stays.
      return performance.now() - window.__restedAt > 1400;
    }, atRest, { timeout: 20000, what: 'the drawing to come to rest at the start' });
    // It cannot have come to rest before it had been through every repetition.
    assert.ok(Date.now() - opened >= PLAYS * REP_MS, `it rested ${Date.now() - opened} ms after it appeared, and ${PLAYS} repetitions take ${PLAYS * REP_MS}`);
    // A tap plays it again.
    await page.tap('.sheet [data-action=replay]');
    await page.waitFor((rest) => [...document.querySelector('.sheet .form-well svg.form').children].map((el) => el.getAttribute('d') || `${el.getAttribute('cx')} ${el.getAttribute('cy')}`).join('|') !== rest, atRest, { timeout: 4000, what: 'the drawing to move again' });
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();

    // A phone that asks for less motion is shown both ends of the repetition at once, and nothing moves.
    await page.media({ reduce: true, scheme: 'light' });
    await openSheetFor();
    const still = await seen('.sheet .form-well');
    assert.equal(still.cls, 'form is-still');
    assert.deepEqual(still.shapes, shapesOf(formStill(lift.id)));
    assert.equal(still.numbers, numbersOf(formStill(lift.id)));
    assert.ok(still.shapes.filter((name) => name.includes('is-ghost')).length >= 6);
    assert.equal(await page.count('.sheet [data-action=replay]'), 0, 'with nothing to play there is no button to play it');
    await sleep(600);
    assert.equal((await seen('.sheet .form-well')).numbers, still.numbers);
    await audit('program-sheet-form-still');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();
    await page.media({ reduce: false, scheme: 'light' });
  });

  step('Overall or Focus: Settings changes the program, and the log and the weights stay', async () => {
    const before = await stored();
    assert.equal(before.settings.profile, 'overall');
    assert.ok(before.sessions.length >= 1);
    const choices = () => page.evaluate(() => [...document.querySelectorAll('.choice[data-profile]')].map((el) => `${el.dataset.profile}:${el.getAttribute('aria-checked')}`));

    await tab('settings');
    assert.equal(await rowValue('Program'), 'Overall');
    await page.tap('[data-action=profile]');
    await waitKey('profile');
    assert.deepEqual(await choices(), ['overall:true', 'focus:false']);
    await audit('profile');

    // With a log behind it the change is asked about first, and Cancel changes nothing.
    await page.tap('.choice[data-profile=focus]');
    assert.equal(await sheetOpen(), 'Follow Focus?');
    assert.match(await page.text('.sheet .sheet-text'), /^Your log, your weights and your swaps are kept\. Your next workout will be Glutes A, the first day of Focus\.$/);
    await audit('profile-confirm');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();
    assert.deepEqual(await stored(), before);
    assert.deepEqual(await choices(), ['overall:true', 'focus:false']);

    await page.tap('.choice[data-profile=focus]');
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Now following Focus');
    await page.waitFor(() => document.querySelector('.choice.is-on')?.dataset.profile === 'focus');
    const focus = await stored();
    assert.equal(focus.settings.profile, 'focus');
    assert.equal(focus.rotationIndex, 0);
    assert.deepEqual(focus.sessions, before.sessions);
    assert.deepEqual(focus.exercises, before.exercises);
    assert.deepEqual(focus.slotOverrides, before.slotOverrides);
    assert.deepEqual({ ...focus.settings, profile: 'overall' }, before.settings);
    await shot('profile-focus');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await rowValue('Program'), 'Focus');

    // Program shows the four days of Focus. A lift that is in both programs has brought its weight with it.
    await tab('program');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.day')].map((el) => el.dataset.day)), PROGRAMS.focus.days.map((day) => day.id));
    assert.equal(await page.text('.titlebar .eyebrow'), 'Four days, glutes first');
    assert.equal(await page.evaluate(() => document.querySelector('.day .pill.is-on')?.closest('.day').dataset.day), 'glutes-a');
    assert.equal(await page.text('.day[data-day="focus-upper"] .slot[data-slot="0"] .slot-name'), 'Seated Smith Shoulder Press');
    const carried = [];
    for (const day of PROGRAMS.focus.days) {
      for (const [index, slot] of day.slots.entries()) {
        const target = before.exercises[slot.exercise]?.target;
        const shown = await page.text(`.day[data-day="${day.id}"] .slot[data-slot="${index}"] .slot-target`);
        if (EXERCISES[slot.exercise].load === 'bodyweight') assert.equal(shown, 'Bodyweight', slot.exercise);
        else if (target == null) assert.equal(shown, 'No target yet', slot.exercise);
        else { assert.equal(shown, `${fmtWeight(target)} lb`, slot.exercise); carried.push(slot.exercise); }
      }
    }
    assert.ok(carried.length >= 2, `lifts that brought their weight across: ${carried.join(', ') || 'none'}`);
    assert.ok((await page.text('#screen')).includes('Glutes are trained on three days a week, shoulders and back on two.'));
    await audit('program-focus');

    // Progress keeps the workouts of the other program, and compares days of this one.
    await tab('progress');
    assert.equal(await page.text('.titlebar .eyebrow'), `${before.sessions.length} ${before.sessions.length === 1 ? 'workout' : 'workouts'} logged`);
    await progressView('training');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-seg=day] .segment')].map((el) => el.dataset.value)), PROGRAMS.focus.days.map((day) => day.id));
    // The weekly sets are counted against what Focus plans. A group it gives no sets to is listed only if something was done for it.
    const listed = await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-groups"] .bar-row .bar-label')].map((el) => el.textContent));
    for (const group of ['Hamstrings and glutes', 'Quads', 'Core', 'Shoulders', 'Back', 'Chest']) assert.ok(listed.includes(group), `${group} is listed`);
    assert.ok(!listed.includes('Calves'), 'Calves: nothing planned and nothing done, so not listed');
    assert.equal(new Set(listed).size, listed.length);
    await audit('progress-training-focus');
    await progressView('overview');

    // Today offers the first day of Focus, and its workout holds the lifts of that day, the first one drawn.
    await tab('today');
    assert.equal(await page.text('.next .next-name'), 'Glutes A');
    await page.tap('[data-action=start]');
    await waitKey('workout');
    assert.equal(await page.text('.navbar-name'), 'Glutes A');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ex')].map((el) => el.dataset.exercise)), PROGRAMS.focus.days[0].slots.map((slot) => slot.exercise));
    assert.equal(await page.evaluate(() => document.querySelector('.ex.is-open svg.form').dataset.form), 'smith-hip-thrust');
    await audit('workout-focus');

    // The program cannot be changed in the middle of a workout.
    await page.tap('[data-action=back]');
    await waitKey('today');
    await tab('settings');
    await page.tap('[data-action=profile]');
    await waitKey('profile');
    assert.ok((await page.text('#screen')).includes('A workout is in progress. Finish it before you change the program.'));
    await page.tap('.choice[data-profile=overall]');
    await toastText('Finish your workout first');
    assert.equal((await stored()).settings.profile, 'focus');
    await page.tap('[data-action=back]');
    await waitKey('settings');

    // Put everything back as it was, so the rest of this run is on the program of the brief.
    await page.chooseFiles('[data-action=import]', [await backupFile('before-focus.json', before)]);
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Backup restored');
    assert.deepEqual(await stored(), before);
    await tab('program');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.day')].map((el) => el.dataset.day)), DAYS.map((day) => day.id));
  });

  step('a program of one\u2019s own: built from the library like a playlist, kept while unfinished, followed, and put away without losing the log', async () => {
    const before = await stored();
    assert.deepEqual([before.settings.profile, before.programs, before.draft], ['overall', [], null]);
    assert.ok(before.sessions.length >= 1);
    const tracks = () => page.evaluate(() => [...document.querySelectorAll('.track')].map((el) => el.dataset.exercise));

    // The Program tab leads to the list of programs, and from there to the builder, here with a copy of Focus to change.
    await tab('program');
    await page.tap('[data-action=profile]');
    await waitKey('profile');
    await page.tap('[data-action=new-program]');
    assert.equal(await sheetOpen(), 'New Program');
    await page.tap('.sheet [data-action=draft-copy-focus]');
    await waitKey('builder');
    assert.equal(await page.evaluate(() => document.querySelector('[data-field="program-name"]').value), 'My Focus');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.daytab:not(.is-add) .daytab-name')].map((el) => el.textContent)), PROGRAMS.focus.days.map((day) => day.name));
    const first = PROGRAMS.focus.days[0].slots.map((slot) => slot.exercise);
    assert.deepEqual(await tracks(), first);
    await audit('builder-copy');

    // An exercise is moved down its day with its arrow.
    await page.tap(`.track[data-exercise="${first[0]}"] [data-action=move-down]`);
    await page.waitFor((id) => document.querySelector('.track')?.dataset.exercise !== id, first[0]);
    assert.deepEqual(await tracks(), [first[1], first[0], ...first.slice(2)]);
    assert.equal(await page.evaluate(() => document.querySelector('.track [data-action=move-up]').disabled), true, 'the first cannot go higher');
    // The two do not swap places in a blink: each slides to where the other was.
    await still();
    const sliding = await page.evaluate((id) => {
      document.querySelector(`.track[data-exercise="${id}"] [data-action=move-up]`).click();
      return document.getAnimations().filter((a) => a.effect?.target?.classList?.contains('track') && a.playState === 'running').length;
    }, first[0]);
    assert.equal(sliding, 2, 'the exercise that moves up and the one it passes');
    assert.deepEqual(await tracks(), first);
    await still();
    await page.tap(`.track[data-exercise="${first[0]}"] [data-action=move-down]`);
    await page.waitFor((id) => document.querySelector('.track')?.dataset.exercise !== id, first[0]);
    assert.deepEqual(await tracks(), [first[1], first[0], ...first.slice(2)]);

    // A tap on one opens its sets, its reps and its rest, each of which can be changed.
    await page.tap(`.track[data-exercise="${first[0]}"] [data-action=edit-slot]`);
    assert.equal(await sheetOpen(), 'Sets, reps and rest');
    assert.equal(await page.text('.sheet .sheet-title'), EXERCISES[first[0]].name);
    assert.equal(await page.text('.sheet .sheet-meta'), '3 \u00d7 8\u201312 \u00b7 Rest 2:30 \u00b7 Smith machine');
    await audit('builder-slot');
    await page.tap('.sheet button[aria-label="More sets"]');
    await page.tap('.sheet button[aria-label="Fewer seconds of rest"]');
    await page.tap('.sheet button[aria-label="More reps at the top of the range"]');
    await page.waitFor(() => document.querySelector('.sheet .sheet-meta')?.textContent === '4 \u00d7 8\u201313 \u00b7 Rest 2:15 \u00b7 Smith machine', { timeout: 5000, what: 'the sheet to show 4 sets of 8 to 13 with 2:15 rest' });
    await page.tap('.sheet [data-action=confirm]');
    await sheetsGone();
    assert.equal(await page.text(`.track[data-exercise="${first[0]}"] .track-sub`), '4 \u00d7 8\u201313 \u00b7 Rest 2:15');

    // And the way to take it out of the day.
    await page.tap(`.track[data-exercise="${first[2]}"] [data-action=edit-slot]`);
    await sheetOpen();
    await page.tap('.sheet [data-action=remove-slot]');
    await sheetsGone();
    assert.deepEqual(await tracks(), [first[1], first[0], ...first.slice(3)]);

    // A fifth day, filled from the library: by searching, by muscle group, and through an exercise's own sheet.
    await page.tap('[data-action=add-day]');
    await page.waitFor(() => document.querySelectorAll('.daytab:not(.is-add)').length === 5, { timeout: 5000, what: 'a fifth day' });
    assert.equal(await page.text('.daytab.is-on .daytab-name'), 'Day 5');
    await typeInto('[data-field="day-name"]', 'Extras');
    await page.waitFor(() => document.querySelector('.daytab.is-on .daytab-name')?.textContent === 'Extras', { timeout: 5000, what: 'the day to be called Extras' });
    await page.tap('[data-action=add-exercises]');
    await waitKey('library-pick');
    assert.equal(await page.text('.navbar-name'), 'Add to Extras');
    await typeInto('.search-input', 'nordic');
    await page.waitFor(() => document.querySelectorAll('.tile-card').length === 1, { timeout: 5000, what: 'the one exercise that matches' });
    assert.equal(await page.text('.library-lead'), '1 of 75 exercises');
    await page.tap('.tile-card[data-exercise="nordic-curl"] [data-action=toggle-exercise]');
    await page.waitFor(() => document.querySelector('.tile-card[data-exercise="nordic-curl"]').classList.contains('is-added'));
    await page.tap('.search-clear');
    await page.waitFor(() => document.querySelectorAll('.tile-card').length === 75, { timeout: 5000, what: 'the whole library again' });
    assert.equal(await page.evaluate(() => document.querySelector('.search-input').value), '');

    await page.tap('.filters [data-group="Core"]');
    await page.waitFor(() => document.querySelector('.filters .chip.is-on')?.dataset.group === 'Core');
    const core = Object.values(EXERCISES).filter((ex) => ex.group === 'Core').map((ex) => ex.id);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.tile-card')].map((el) => el.dataset.exercise)), core);
    // Every tile carries the drawing of its exercise: the start of the repetition with the far end faint, and nothing moving.
    assert.equal(await page.count('.tile-card svg.form.is-still'), core.length);
    assert.equal(await page.count('.tile-card svg.form.is-moving'), 0);
    await audit('library-core');
    await page.tap('.tile-card[data-exercise="side-plank"] [data-action=about-exercise]');
    assert.equal(await sheetOpen(), 'About this exercise');
    assert.equal(await page.text('.sheet .sheet-title'), 'Side Plank');
    assert.equal(await page.text('.sheet .why-text'), EXERCISES['side-plank'].why);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sheet .why-sources li')].map((el) => el.textContent)), EXERCISES['side-plank'].src.map((key) => SOURCES[key]));
    assert.equal(await page.evaluate(() => document.querySelector('.sheet svg.form').dataset.form), 'side-plank');
    await audit('library-exercise');
    await page.tap('.sheet [data-action=confirm]');
    await sheetsGone();
    await page.waitFor(() => document.querySelector('.tile-card[data-exercise="side-plank"]').classList.contains('is-added'));
    assert.equal(await page.text('.tray-title'), 'Extras \u00b7 2 exercises');
    // A second tap on a tile takes the exercise out again.
    await page.tap('.tile-card[data-exercise="plank"] [data-action=toggle-exercise]');
    await page.waitFor(() => document.querySelector('.tile-card[data-exercise="plank"]').classList.contains('is-added'));
    await page.tap('.tile-card[data-exercise="plank"] [data-action=toggle-exercise]');
    await page.waitFor(() => !document.querySelector('.tile-card[data-exercise="plank"]').classList.contains('is-added'));
    assert.equal(await page.text('.tray-sub'), 'Nordic Hamstring Curl, Side Plank');
    await page.tap('[data-action=library-done]');
    await waitKey('builder');
    assert.deepEqual(await tracks(), ['nordic-curl', 'side-plank']);

    // Unfinished, it is kept: the app is closed and opened, and the way back to it is on the list of programs.
    const draft = (await stored()).draft;
    assert.equal(draft.name, 'My Focus');
    assert.deepEqual(draft.days.map((day) => day.slots.length), [4, 6, 5, 6, 2]);
    await page.goto(appUrl);
    await waitKey('today');
    assert.deepEqual((await stored()).draft, draft);
    await tab('settings');
    assert.equal(await rowValue('Program'), 'Overall');
    await page.tap('[data-action=profile]');
    await waitKey('profile');
    assert.equal(await page.text('.banner .banner-title'), 'Unfinished Program');
    await audit('programs-draft');
    await page.tap('[data-action=draft-resume]');
    await waitKey('builder');
    assert.equal(await page.text('.daytab.is-on .daytab-name'), 'Extras');
    assert.deepEqual(await tracks(), ['nordic-curl', 'side-plank']);

    // Saved, it can be followed at once: the log and the weights stay.
    await page.tap('[data-action=save-program]');
    assert.equal(await sheetOpen(), 'Follow My Focus now?');
    // What slid away was the builder as it stood, not what is drawn in its place once the draft is gone.
    assert.equal(await page.evaluate(() => document.querySelector('.ghosts').dataset.last), 'builder');
    await audit('program-follow');
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Now following My Focus');
    await waitKey('profile');
    const own = await stored();
    assert.equal(own.settings.profile, 'my1');
    assert.equal(own.draft, null);
    assert.equal(own.rotationIndex, 0);
    assert.deepEqual(own.sessions, before.sessions);
    assert.deepEqual(own.exercises, before.exercises);
    assert.equal(own.programs.length, 1);
    assert.deepEqual(own.programs[0].days.map((day) => [day.id, day.name]), [['my1-1', 'Glutes A'], ['my1-2', 'Upper'], ['my1-3', 'Glutes B'], ['my1-4', 'Glutes C'], ['my1-5', 'Extras']]);
    assert.deepEqual(own.programs[0].days[0].slots[1], { exercise: first[0], sets: 4, lo: 8, hi: 13, rest: 135, alternate: PROGRAMS.focus.days[0].slots[0].alternate });
    assert.equal(await page.evaluate(() => document.querySelector('.choice.is-on').dataset.profile), 'my1');
    const weekly = own.programs[0].days.reduce((n, day) => n + day.slots.reduce((m, slot) => m + slot.sets, 0), 0);
    assert.equal(await page.text('.choice[data-profile=my1] .choice-sets'), `5 days \u00b7 ${weekly} sets a week`);
    await audit('programs-own');

    // The Program tab shows its five days, and Today its first. A week of it is five sessions, not four.
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await rowValue('Program'), 'My Focus');
    assert.ok((await page.text('#screen')).includes('The program is built for five sessions a week. You have picked 4.'));
    await tab('program');
    assert.equal(await page.text('.titlebar .eyebrow'), 'Five days, your own');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.day')].map((el) => el.dataset.day)), ['my1-1', 'my1-2', 'my1-3', 'my1-4', 'my1-5']);
    assert.equal(await page.text('.day[data-day="my1-5"] .day-name'), 'Extras');
    assert.equal(await page.text('.day[data-day="my1-1"] .slot[data-slot="1"] .slot-sub'), '4 \u00d7 8\u201313');
    await audit('program-own');
    await tab('today');
    assert.equal(await page.text('.next .next-name'), 'Glutes A');
    assert.match(await page.text('.week-count'), / of 5 sessions$/);
    // With more than four days, the workout whose volume is charted is chosen from a list.
    await tab('progress');
    await progressView('training');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-select=day] option')].map((el) => el.value)), ['my1-1', 'my1-2', 'my1-3', 'my1-4', 'my1-5']);
    await audit('progress-training-own');
    await progressView('overview');

    // A workout of it is logged under the name of its day, and the program cannot be saved over meanwhile.
    await tab('today');
    await page.tap('[data-action=start]');
    await waitKey('workout');
    assert.equal(await page.text('.navbar-name'), 'Glutes A');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ex')].map((el) => el.dataset.exercise)), own.programs[0].days[0].slots.map((slot) => slot.exercise));
    assert.equal((await stored()).activeSession.dayName, 'Glutes A');
    await page.tap('[data-action=back]');
    await waitKey('today');
    await tab('program');
    await page.tap('[data-action=edit-program]');
    await waitKey('builder');
    await page.tap('[data-action=save-program]');
    await toastText('Finish your workout first');
    await page.tap('[data-action=back]');
    await waitKey('program');
    assert.equal((await stored()).draft, null, 'a draft in which nothing was changed is not kept');
    assert.equal(await page.evaluate(() => document.querySelector('.ghosts').dataset.last), 'builder');

    // Put everything back as it was. The programs go with the document they are part of.
    await tab('settings');
    await page.chooseFiles('[data-action=import]', [await backupFile('before-own.json', before)]);
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Backup restored');
    assert.deepEqual(await stored(), before);
    await tab('program');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.day')].map((el) => el.dataset.day)), DAYS.map((day) => day.id));
  });

  step('settings: equipment, increments and ease-in are stored; version and storage are shown', async () => {
    await tab('settings');
    assert.equal(await rowValue('Version'), APP_VERSION);
    assert.equal(await rowValue('Log'), '1 workout');
    assert.equal(await rowValue('Last Backup'), 'Never');
    await page.waitFor(() => [...document.querySelectorAll('.row')].some((el) => el.querySelector('.row-title')?.textContent === 'Storage' && ['Protected', 'Not guaranteed'].includes(el.querySelector('.row-value')?.textContent)), { timeout: 8000, what: 'the storage status' });
    await page.waitFor(() => [...document.querySelectorAll('.row')].some((el) => el.querySelector('.row-title')?.textContent === 'Offline Use' && el.querySelector('.row-value')?.textContent === 'Ready'), { timeout: 15000, what: 'the app files to be saved for offline use' });
    assert.ok((await page.text('#screen')).includes('Removing the Home Screen icon removes the data'));
    assert.equal(await rowValue('Screen'), `${PHONE.width} \u00d7 ${PHONE.height}`);
    await audit('settings');

    await page.tap('[data-action=equip-bars]');
    await waitKey('equipment-bars');
    await page.tap('button[aria-label="More pairs of 2.5 pound plates"]');
    await page.waitFor(() => [...document.querySelectorAll('.note')].some((el) => el.textContent === 'Barbell: 45 to 250 lb, smallest step 5 lb.'));
    await audit('equipment-bars');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await rowValue('Bars and Plates'), '45 lb bar, 6 plate sizes');
    let doc = await stored();
    assert.equal(doc.settings.platePairs['2.5'], 1);
    assert.deepEqual(doc.settings.cable.hornPlates, [2.5, 5]);

    await page.tap('[data-action=equip-cable]');
    await waitKey('equipment-cable');
    assert.ok((await page.text('#screen')).includes('Cable: 10 to 227.5 lb, smallest step 2.5 lb.'));
    await audit('equipment-cable');
    await page.tap('[data-action=back]');
    await waitKey('settings');

    // Dumbbells: the set that came filled in, then a list of one's own, then the set again in one tap.
    assert.equal(await rowValue('Dumbbells'), 'SelectTech 552');
    await page.tap('[data-action=equip-dumbbells]');
    await waitKey('equipment-dumbbells');
    assert.equal(await page.count('.chip.is-removable'), 15);
    await audit('equipment-dumbbells-preset');
    await page.tap('[data-action=clear-dumbbells]');
    await page.waitFor(() => document.querySelectorAll('.chip.is-removable').length === 0);
    assert.equal(await page.text('[data-action=use-preset]'), 'Use SelectTech 552');
    await page.tap('input[data-field=from]');
    await page.type('10');
    await page.tap('input[data-field=to]');
    await page.type('30');
    await page.tap('[data-action=add-dumbbells]');
    await page.waitFor(() => document.querySelectorAll('.chip.is-removable').length === 5);
    assert.equal(await page.count('.preset-name'), 0);
    await audit('equipment-dumbbells');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await rowValue('Dumbbells'), '5 weights');
    assert.deepEqual((await stored()).settings.dumbbells, [10, 15, 20, 25, 30]);

    // A typed increment replaces the old one.
    await typeInto('input[aria-label="Standard increase in pounds"]', '2.5');
    assert.equal((await stored()).settings.increments.standard, 2.5);

    // Ease-in off and on again.
    await page.tap('.switch:has(input[aria-label="Ease In"])');
    await page.waitFor(() => document.querySelector('input[aria-label="Ease In"]').checked === false);
    assert.equal((await stored()).settings.easeIn, false);
    await page.tap('.switch:has(input[aria-label="Ease In"])');
    await page.waitFor(() => document.querySelector('input[aria-label="Ease In"]').checked === true);

    // Everything is still there after a reload. Then put the equipment back as the brief has it.
    doc = await stored();
    await page.reload();
    await waitKey('today');
    assert.deepEqual(await stored(), doc);
    await tab('settings');
    await page.tap('[data-action=equip-bars]');
    await waitKey('equipment-bars');
    await page.tap('button[aria-label="Fewer pairs of 2.5 pound plates"]');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    await page.tap('[data-action=equip-dumbbells]');
    await waitKey('equipment-dumbbells');
    await page.tap('[data-action=use-preset]');
    await page.waitFor(() => document.querySelectorAll('.chip.is-removable').length === 15);
    assert.equal(await page.text('.preset-name'), 'Bowflex SelectTech 552');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await rowValue('Dumbbells'), 'SelectTech 552');
    await typeInto('input[aria-label="Standard increase in pounds"]', '5');
    assert.deepEqual((await stored()).settings, defaultDoc().settings);
  });

  step('appearance: a theme recolours the app at once, and an icon is offered to the Home Screen with the way to get it there', async () => {
    const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    const touchIcon = () => page.evaluate(() => document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'));
    const look = async () => (await stored()).settings.appearance;
    assert.equal(await rowValue('Theme'), 'Green');
    assert.equal(await rowValue('App Icon'), 'Barbell, Green');
    assert.equal(await accent(), '#0A7A50');

    /* The theme. */
    await page.tap('[data-action=theme]');
    await waitKey('theme');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.tint')].map((el) => el.getAttribute('aria-label'))), ['Green', 'Teal', 'Blue', 'Indigo', 'Purple', 'Pink', 'Red', 'Orange', 'Gold', 'Graphite']);
    assert.equal(await page.evaluate(() => document.querySelector('.tint.is-on').dataset.tint), 'green');
    await audit('theme');
    await page.tap('.tint[data-tint=blue]');
    await page.waitFor(() => document.documentElement.dataset.tint === 'blue');
    assert.equal(await accent(), '#0B62D6');
    // Not only a value in the styles: what is selected really is drawn in it.
    await page.waitFor(() => getComputedStyle(document.querySelector('.tab.is-on')).color === 'rgb(11, 98, 214)', { timeout: 4000, what: 'the open tab to be drawn in blue' });
    assert.equal(await page.evaluate(() => document.querySelector('.tint.is-on').dataset.tint), 'blue');
    assert.deepEqual(await look(), { tint: 'blue', icon: 'barbell-green' });
    await shot('theme-blue');
    // The theme has its own colour for a dark page, and light and dark still come from the phone.
    await page.media({ reduce: false, scheme: 'dark' });
    assert.equal(await accent(), '#5CA8FF');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
    await shot('theme-blue-dark');
    await page.media({ reduce: false, scheme: 'light' });
    // It is still blue after the app is closed and opened again.
    await page.reload();
    await waitKey('today');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.tint), 'blue');
    await audit('today-blue');
    await tab('settings');
    assert.equal(await rowValue('Theme'), 'Blue');

    /* The icon. */
    await page.tap('[data-action=app-icon]');
    await waitKey('appicon');
    assert.equal(await touchIcon(), 'icons/app-barbell-green.png');
    assert.equal(await page.count('.design'), 4);
    assert.equal(await page.count('.tint'), 12);
    await page.tap('[data-design=dumbbell]');
    await page.waitFor(() => document.querySelector('.home-icon').dataset.icon === 'dumbbell-green');
    await page.tap('[data-colour=orange]');
    await page.waitFor(() => document.querySelector('.home-icon').dataset.icon === 'dumbbell-orange');
    // The page now names that picture for the Home Screen, and the picture is there to be had.
    assert.equal(await touchIcon(), 'icons/app-dumbbell-orange.png');
    assert.deepEqual(await page.evaluate(async () => { const img = document.querySelector('.home-icon img'); await img.decode(); return [img.getAttribute('src'), img.naturalWidth, img.naturalHeight]; }), ['icons/app-dumbbell-orange.png', 180, 180]);
    // Every design is shown in the colour chosen.
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.design img')].map((el) => el.getAttribute('src'))), ['barbell', 'dumbbell', 'plate', 'bars'].map((d) => `icons/app-${d}-orange.png`));
    assert.deepEqual(await look(), { tint: 'blue', icon: 'dumbbell-orange' });
    // In a browser, getting it onto the Home Screen is three steps.
    assert.equal(await page.count('.howto-step'), 3);
    await audit('app-icon');

    // From the Home Screen it is a move: a backup, the link, the new icon, the restore, and the old icon removed.
    await page.evaluate(() => { window.__app.standalone = true; window.__app.render(); });
    await page.waitFor(() => document.querySelectorAll('.howto-step').length === 5);
    assert.ok((await page.text('#screen')).includes('iOS gives an app its icon at the moment it is added to the Home Screen'));
    await page.evaluate(() => {
      window.__copied = null;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.__copied = text; } } });
    });
    await page.tap('[data-action=icon-link]');
    assert.equal(await page.waitFor(() => window.__copied, { timeout: 4000, what: 'the link to be copied' }), `${appUrl}?icon=dumbbell-orange`);
    await toastText('Link copied');
    await audit('app-icon-home-screen');
    // Where the phone will not copy for the app, the link is shown to be copied by hand.
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('not allowed'); } } }); });
    await page.tap('[data-action=icon-link]');
    assert.equal(await sheetOpen(), 'Copy This Link');
    assert.equal(await page.text('.sheet .linkbox'), `${appUrl}?icon=dumbbell-orange`);
    await audit('app-icon-link-sheet');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();

    // That link, opened in a browser, starts on how to add the app, with the icon it names.
    await page.goto(`${appUrl}?icon=plate-indigo`);
    await waitKey('install');
    assert.equal(await touchIcon(), 'icons/app-plate-indigo.png');
    assert.equal(await page.evaluate(() => document.querySelector('.home-icon').dataset.icon), 'plate-indigo');
    assert.deepEqual(await look(), { tint: 'blue', icon: 'plate-indigo' });
    assert.equal(await page.count('.tabbar'), 0);
    await audit('install');
    await page.tap('[data-action=install-done]');
    await waitKey('today');
    // On Today, a browser is still told about the Home Screen, with the way back to that screen.
    assert.equal(await page.text('.banner [data-action=install]'), 'Choose an Icon');
    // A link that names no icon changes nothing and opens the app as usual.
    await page.goto(`${appUrl}?icon=kettlebell-mauve`);
    await waitKey('today');
    assert.equal(await touchIcon(), 'icons/app-plate-indigo.png');
    assert.deepEqual(await look(), { tint: 'blue', icon: 'plate-indigo' });

    // Back to the green barbell.
    await page.goto(appUrl);
    await waitKey('today');
    await tab('settings');
    await page.tap('[data-action=theme]');
    await waitKey('theme');
    await page.tap('.tint[data-tint=green]');
    await page.waitFor(() => document.documentElement.dataset.tint === 'green');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    await page.tap('[data-action=app-icon]');
    await waitKey('appicon');
    await page.tap('[data-design=barbell]');
    await page.waitFor(() => document.querySelector('.home-icon').dataset.icon === 'barbell-indigo');
    await page.tap('[data-colour=green]');
    await page.waitFor(() => document.querySelector('.home-icon').dataset.icon === 'barbell-green');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal(await accent(), '#0A7A50');
    assert.equal(await touchIcon(), 'icons/app-barbell-green.png');
    assert.deepEqual((await stored()).settings, defaultDoc().settings);
  });

  let exportedText = null;

  step('export: through the share sheet where there is one, otherwise as a file to save', async () => {
    // With a share sheet (as on the phone).
    await page.evaluate(() => {
      window.__shared = [];
      navigator.canShare = (data) => Boolean(data && data.files && data.files.length);
      navigator.share = async (data) => { window.__shared.push({ name: data.files[0].name, type: data.files[0].type, text: await data.files[0].text() }); };
    });
    await page.tap('[data-action=export]');
    const shared = await page.waitFor(() => window.__shared[0] || null, { timeout: 5000, what: 'the backup to reach the share sheet' });
    await toastText('Backup exported');
    assert.match(shared.name, /^workout-backup-\d{4}-\d{2}-\d{2}\.json$/);
    assert.equal(shared.type, 'application/json');
    const fromShare = JSON.parse(shared.text);
    assert.equal(fromShare.schemaVersion, SCHEMA_VERSION);
    assert.deepEqual(fromShare, await stored(), 'the file holds exactly what is stored');
    assert.equal(await rowValue('Last Backup'), 'today');

    // Without one: a real download.
    await page.evaluate(() => { navigator.canShare = undefined; });
    await page.tap('[data-action=export]');
    assert.equal(await sheetOpen(), 'Save Your Backup');
    const link = await page.evaluate(() => { const a = document.querySelector('.sheet a[data-action=download]'); return { name: a.getAttribute('download'), href: a.getAttribute('href') }; });
    assert.ok(link.href.startsWith(`blob:${origin}/`), link.href);
    await audit('export-sheet');
    await page.tap('.sheet a[data-action=download]');
    let saved = null;
    for (let i = 0; i < 100 && !saved; i++) {
      await sleep(100);
      saved = (await readdir(work)).find((name) => name === link.name) || null;
    }
    assert.ok(saved, 'the backup file was saved');
    await sheetsGone();
    exportedText = await readFile(join(work, saved), 'utf8');
    assert.deepEqual(JSON.parse(exportedText), await stored(), 'the saved file holds exactly what is stored');
  });

  step('erase needs the word typed; a restore from the first screen brings everything back exactly', async () => {
    const before = await stored();
    await page.tap('[data-action=erase]');
    assert.equal(await sheetOpen(), 'Erase all data?');
    const locked = () => page.evaluate(() => document.querySelector('.sheet [data-action=confirm]').disabled);
    assert.equal(await locked(), true);
    await page.tap('.sheet input.field');
    await page.waitFor(() => document.activeElement === document.querySelector('.sheet input.field'));
    await page.type('eras');
    await page.waitFor(() => document.querySelector('.sheet input.field').value === 'eras');
    assert.equal(await locked(), true);
    await audit('erase-sheet');
    await page.type('e');
    await page.waitFor(() => document.querySelector('.sheet [data-action=confirm]').disabled === false);
    await page.press('Enter');
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('setup-welcome');
    await toastText('All data erased');
    assert.deepEqual(await stored(), defaultDoc());

    // A file that is not a backup, and one from a newer version, are refused with a reason.
    await page.chooseFiles('[data-action=restore]', [await backupFile('notes.json', 'this is not a backup')]);
    assert.equal(await sheetOpen(), 'Import Failed');
    assert.equal(await page.text('.sheet .sheet-text'), 'This file is not a workout backup.');
    await page.tap('.sheet [data-action=confirm]');
    await sheetsGone();
    await page.chooseFiles('[data-action=restore]', [await backupFile('newer.json', { ...before, schemaVersion: SCHEMA_VERSION + 1 })]);
    assert.equal(await sheetOpen(), 'Import Failed');
    assert.match(await page.text('.sheet .sheet-text'), /newer version of the app/);
    await audit('import-failed-sheet');
    await page.tap('.sheet [data-action=confirm]');
    await sheetsGone();
    assert.deepEqual(await stored(), defaultDoc());

    // The real backup.
    await page.chooseFiles('[data-action=restore]', [await backupFile('exported.json', exportedText)]);
    assert.equal(await sheetOpen(), 'Restore this backup?');
    assert.match(await page.text('.sheet .sheet-text'), /holds 1 workout, with your equipment, settings and targets\.$/);
    await audit('restore-sheet');
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('today');
    await toastText('Backup restored');
    assert.deepEqual(await stored(), before, 'export then import restores the document exactly');
    assert.deepEqual(await stored(), JSON.parse(exportedText));
    await page.reload();
    await waitKey('today');
    assert.deepEqual(await stored(), before, 'and it is still there after a reload');
  });

  /* Eight weeks of training, to give the dashboard something to show. */
  let history = null;

  step('import replaces the log only after a clear question, and Cancel changes nothing', async () => {
    history = buildHistory(Date.now());
    assert.equal(history.sessions.length % 4, 3);
    const before = await stored();
    const file = await backupFile('history.json', history);
    await tab('settings');

    await page.chooseFiles('[data-action=import]', [file]);
    assert.equal(await sheetOpen(), 'Replace everything on this phone?');
    assert.ok((await page.text('.sheet .sheet-text')).includes(`holds ${history.sessions.length} workouts. It will replace the 1 workout on this phone`));
    await audit('import-sheet');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();
    assert.deepEqual(await stored(), before);

    await page.chooseFiles('[data-action=import]', [file]);
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Backup restored');
    assert.deepEqual(await stored(), history);
    assert.equal(await rowValue('Log'), `${history.sessions.length} workouts`);
  });

  step('dashboard with weeks of history: highlights, the lifts, the training load, records and comparisons', async () => {
    await tab('progress');
    await progressView('overview');
    const now = Date.now();
    const todayKey = localDateKey(now);
    const week = S.weekOverview(history, now);
    const records = S.allRecords(history);
    const weeksText = (n) => (n === 1 ? '1 week' : `${n} weeks`);
    assert.equal(await page.text('.eyebrow'), `${history.sessions.length} workouts logged`);
    assert.equal(await page.text('.stat-num'), String(week.thisWeek));
    assert.ok((await page.text('.stat-sub')).includes(week.streak === 0 ? 'No streak yet' : `${week.streak}-week streak`));
    const sofar = A.thisWeek(history, todayKey, records);
    const kpis = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.kpi')].map((el) => [el.querySelector('.kpi-label').textContent, el.querySelector('.kpi-value').textContent])));
    assert.equal(kpis.Sets, String(sofar.sets));
    assert.equal(kpis.Records, String(sofar.records));

    // Highlights: the facts the analytics give, in that order, in words.
    const highlights = A.highlights(history, todayKey, records);
    assert.ok(highlights.length >= 2, 'weeks of training give something to point out');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-highlight]')].map((el) => el.dataset.highlight)), highlights.map((item) => item.kind));
    const habit = highlights.find((item) => item.kind === 'habit');
    assert.equal(await page.text('[data-highlight=habit] .row-title'), `${habit.kept} of ${habit.planned} planned sessions done`);
    const recent = highlights.find((item) => item.kind === 'records');
    if (recent) assert.equal(await page.text('[data-highlight=records] .row-title'), `${recent.count} ${recent.count === 1 ? 'record' : 'records'} in the last 30 days`);
    // A highlight about a lift opens that lift.
    const about = highlights.find((item) => item.exerciseId);
    if (about) {
      assert.ok((await page.text(`[data-highlight=${about.kind}] .row-title`)).startsWith(EXERCISES[about.exerciseId].name));
      await page.tap(`[data-highlight=${about.kind}]`);
      await waitKey(`lift-${about.exerciseId}`);
      assert.equal(await page.text('.detail-title'), EXERCISES[about.exerciseId].name);
      await page.tap('[data-action=back]');
      await waitKey('progress');
    }

    // Consistency, with the habit in figures.
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-weeks"] rect.wk')].map((el) => el.getAttribute('class').match(/wk-\d/)[0])),
      week.weeks.map((w) => `wk-${Math.min(w.count, 4)}`),
    );
    const met = week.weeks.filter((w) => w.count >= 4).length;
    assert.equal(await page.text('[data-key="chart-weeks"] .card-sub'), `Last 12 weeks \u00b7 ${met} with all 4 sessions`);
    const steady = A.consistency(history, todayKey);
    assert.ok(steady.weeks >= 6);
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-weeks"] .stat-item')].map((el) => `${el.querySelector('.stat-item-label').textContent}: ${el.querySelector('.stat-item-value').textContent}`)),
      [`Streak: ${weeksText(steady.streak)}`, `Longest: ${weeksText(steady.longest)}`, `A Week: ${Math.round(steady.perWeek * 10) / 10}`, `Kept: ${Math.round((steady.kept / steady.planned) * 100)}%`],
    );

    // The five latest workouts, and the rest behind one row.
    assert.equal(await page.count('[data-action=open-session]'), 5);
    assert.equal(await page.text('[data-action=all-workouts] .row-title'), `All ${history.sessions.length} Workouts`);
    await audit('progress-history');

    // The title is large, in the page. Once it has scrolled away the bar shows it small; back at the top it goes again.
    const smallTitle = () => page.evaluate(() => {
      const name = document.querySelector('.navbar.is-large .navbar-name');
      return { text: name.textContent, shown: getComputedStyle(name.parentNode).opacity === '1' };
    });
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; });
    await page.waitFor(() => !document.getElementById('frame').classList.contains('is-scrolled'), { timeout: 4000, what: 'the page to be back at its top' });
    await still();
    assert.deepEqual(await smallTitle(), { text: 'Progress', shown: false });
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 400; });
    await page.waitFor(() => document.getElementById('frame').classList.contains('is-scrolled'), { timeout: 4000, what: 'the bar to notice the page has scrolled' });
    await still();
    assert.deepEqual(await smallTitle(), { text: 'Progress', shown: true });
    await shot('progress-scrolled');
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; });

    // Every workout, by month, and the latest of them compared with the one before it of the same day.
    await page.tap('[data-action=all-workouts]');
    await waitKey('history');
    assert.equal(await page.count('[data-action=open-session]'), history.sessions.length);
    assert.ok((await page.count('.section-title')) >= 2, 'weeks of training span more than one month');
    await audit('history');
    await page.tap('[data-action=open-session]');
    await waitKey('summary-');
    const latest = history.sessions[history.sessions.length - 1];
    const sum = S.sessionSummary(history, latest);
    assert.match(await page.text('.compare'), sum.change == null ? /^Your last / : Math.round(Math.abs(sum.change) * 100) === 0 ? /^Volume is level with your last / : sum.change > 0 ? /^Volume is up \d+% on your last / : /^Volume is down \d+% on your last /);
    assert.equal(await page.count('.hero ~ .section .row-lead.is-star'), sum.records.length);
    assert.equal(await page.evaluate(() => document.querySelector('[data-action=back]').getAttribute('aria-label')), 'Back to Workouts');
    await audit('summary-history');
    await page.tap('[data-action=back]');
    await waitKey('history');
    await page.tap('[data-action=back]');
    await waitKey('progress');

    /* Lifts. */
    await progressView('lifts');
    const logged = S.loggedExercises(history);
    const from12 = A.rangeFrom('12w', todayKey);
    const points = (id, from) => A.liftSeries(history, id).filter((p) => !from || p.key >= from);
    const linePoints = () => page.evaluate(() => { const line = document.querySelector('[data-key="chart-trend"] .series-line'); return line ? line.getAttribute('d').split('L').length : 0; });
    const trend = points(logged[0], from12);
    assert.ok(trend.length > 2);
    assert.equal(await linePoints(), trend.length);
    assert.equal(await page.text('[data-key="chart-trend"] .end-label'), fmtWeight(Math.round(trend[trend.length - 1].e1rm)));
    assert.equal(await page.count('[data-key="chart-trend"] select option'), logged.length);
    // A tap further along the line moves the tooltip to another session.
    await page.tapAt('[data-key="chart-trend"] svg.plot', 0.12, 0.5);
    await page.waitFor(() => document.querySelector('[data-key="chart-trend"] .chart.has-tip'));
    const firstTip = await page.text('[data-key="chart-trend"] .tip');
    await page.tapAt('[data-key="chart-trend"] svg.plot', 0.85, 0.5);
    await page.waitFor((was) => document.querySelector('[data-key="chart-trend"] .tip').innerText !== was, firstTip);
    await shot('progress-history-trend');
    // A shorter period shows fewer sessions, and all time shows them all.
    const short = points(logged[0], A.rangeFrom('4w', todayKey));
    assert.ok(short.length >= 1 && short.length < trend.length);
    await choose('range', '4w');
    await page.waitFor((count) => { const line = document.querySelector('[data-key="chart-trend"] .series-line'); return (line ? line.getAttribute('d').split('L').length : 0) === (count > 1 ? count : 0); }, short.length, { timeout: 4000, what: 'the chart to show four weeks' });
    await choose('range', 'all');
    await page.waitFor((count) => document.querySelector('[data-key="chart-trend"] .series-line')?.getAttribute('d').split('L').length === count, points(logged[0], null).length, { timeout: 4000, what: 'the chart to show every session' });
    await choose('range', '12w');
    // Another exercise, by its picker.
    const other = logged.find((id) => EXERCISES[id].load === 'bodyweight') || logged[1];
    await page.evaluate((id) => { const select = document.querySelector('[data-key="chart-trend"] select'); select.value = id; select.dispatchEvent(new Event('change', { bubbles: true })); }, other);
    await page.waitFor((count) => document.querySelector('[data-key="chart-trend"] .series-line')?.getAttribute('d').split('L').length === count, points(other, from12).length);

    // Every lift in a row of its own: where it stands, how it is doing, and how far it has moved.
    const lifts = A.liftsOverview(history, from12);
    assert.deepEqual(lifts.map((lift) => lift.exerciseId), logged);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.row.lift')].map((el) => `${el.dataset.exercise}: ${el.dataset.status}`)), lifts.map((lift) => `${lift.exerciseId}: ${lift.status}`));
    assert.equal(await page.count('.row.lift .spark'), lifts.length);
    const moved = (lift) => {
      const change = lift.bodyweight ? lift.change : Math.round(lift.change);
      return change === 0 ? 'No change' : `${change > 0 ? 'Up' : 'Down'} ${Math.round(Math.abs(change) * 10) / 10}`;
    };
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('.row.lift')].map((el) => `${el.querySelector('.lift-value').textContent} / ${el.querySelector('.delta').textContent.replace(/\s+/g, ' ').trim()}`)),
      lifts.map((lift) => `${lift.bodyweight ? `${lift.latest.reps} reps` : `${Math.round(lift.latest.e1rm)} lb`} / ${moved(lift)}`),
    );
    assert.ok(new Set(lifts.map((lift) => lift.status)).size >= 2, 'the lifts are not all doing the same');
    await audit('progress-lifts-history');

    // One lift's own screen: its bests, and every session of it.
    const liftId = logged[0];
    await page.tap(`.row.lift[data-exercise="${liftId}"]`);
    await waitKey(`lift-${liftId}`);
    const bests = A.personalBests(history, liftId);
    assert.equal(await rowValue('Best Estimated 1RM'), `${Math.round(bests.e1rm.value)} lb`);
    assert.equal(await rowValue('Heaviest Set'), `${fmtWeight(bests.heaviest.weight)} lb \u00d7 ${bests.heaviest.reps}`);
    assert.equal(await rowValue('Most Volume in a Session'), `${fmtNumber(bests.volume.value)} lb`);
    const sessions = points(liftId, null);
    assert.equal(await page.count('[data-action=open-session]'), sessions.length);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.section-title')].pop().textContent), `${sessions.length} Sessions`);
    assert.equal(await page.evaluate(() => document.querySelector('[data-key="chart-lift"] .series-line').getAttribute('d').split('L').length), trend.length);
    // The name is at the head of the page; the bar shows it once that has scrolled away, and Back stays where it is.
    const barTitle = () => page.evaluate(() => getComputedStyle(document.querySelector('.navbar .navbar-title')).opacity === '1');
    await still();
    assert.equal(await barTitle(), false);
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 300; });
    await page.waitFor(() => document.getElementById('frame').classList.contains('is-scrolled'), { timeout: 4000, what: 'the bar to notice the page has scrolled' });
    await still();
    assert.equal(await barTitle(), true);
    assert.equal(await page.text('.navbar .navbar-name'), EXERCISES[liftId].name);
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; });
    await page.waitFor(() => !document.getElementById('frame').classList.contains('is-scrolled'), { timeout: 4000, what: 'the page to be back at its top' });
    await still();
    assert.equal(await barTitle(), false);
    await audit('lift-history');
    // A session in the list opens that workout, and Back returns to the lift.
    await page.tap('[data-action=open-session]');
    await waitKey('summary-');
    await page.tap('[data-action=back]');
    await waitKey(`lift-${liftId}`);
    await page.tap('[data-action=back]');
    await waitKey('progress');

    /* Training. */
    await progressView('training');
    // Volume is charted one workout day at a time, each against its own earlier sessions.
    for (const day of DAYS) {
      await choose('day', day.id);
      const series = A.dayVolumeSeries(history, day.id).filter((p) => p.key >= from12);
      assert.ok(series.length > 2, `${day.name} was done more than twice`);
      await page.waitFor((count) => document.querySelector('[data-key="chart-volume"] .series-line')?.getAttribute('d').split('L').length === count, series.length, { timeout: 4000, what: `the volume of every ${day.name}` });
      assert.equal(await page.text('[data-key="chart-volume"] .end-label'), fmtNumber(series[series.length - 1].volume));
      assert.match(await page.text('[data-key="chart-volume"] .fineprint'), new RegExp(`^The latest ${day.name} is (up \\d+% on|down \\d+% on|level with) the one before it\\.$`));
    }
    await page.tap('[data-key="chart-volume"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-volume"] table.data'));
    assert.equal(await page.count('[data-key="chart-volume"] table.data tbody tr'), A.dayVolumeSeries(history, DAYS[DAYS.length - 1].id).filter((p) => p.key >= from12).length);
    await page.tap('[data-key="chart-volume"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-volume"] svg.plot'));

    // How the exercises ended: steps up, holds and misses, with a mark for each.
    const mix = A.outcomeMix(history, from12);
    assert.ok(mix.progress > 0 && mix.hold > 0 && mix.miss > 0);
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('[data-key="chart-outcomes"] [data-outcome]')].map((el) => `${el.dataset.outcome}: ${el.querySelector('strong').textContent}`)),
      [`progress: ${mix.progress}`, `hold: ${mix.hold}`, `miss: ${mix.miss}`],
    );
    assert.equal(await page.count('[data-key="chart-outcomes"] .mix-seg'), 3);
    assert.equal(await page.count('[data-key="chart-outcomes"] [data-outcome] svg'), 3, 'each result has its mark, not only its colour');
    await page.tapAt('[data-key="chart-outcomes"] svg.plot', 0.02, 0.5);
    await page.waitFor(() => document.querySelector('[data-key="chart-outcomes"] .chart.has-tip'));
    assert.equal(await page.text('[data-key="chart-outcomes"] .tip'), `${mix.progress} of ${mix.total} \u00b7 ${Math.round((mix.progress / mix.total) * 100)}%\nStep Up`);
    await page.tap('[data-key="chart-outcomes"] [data-action=table]');
    await page.waitFor(() => document.querySelectorAll('[data-key="chart-outcomes"] table.data tbody tr').length === 3);
    await page.tap('[data-key="chart-outcomes"] [data-action=table]');
    await page.waitFor(() => document.querySelector('[data-key="chart-outcomes"] svg.plot'));

    // The weeks as bars: a bar for each week with training in it.
    const weeks = A.weeklyTotals(history, todayKey, 12);
    assert.equal(await page.count('[data-key="chart-load"] .col-bar'), weeks.filter((w) => w.sets > 0).length);
    assert.equal(await page.count('[data-key="chart-load"] .col-bar') + await page.count('[data-key="chart-load"] .col-stub'), 12);
    await audit('progress-training-history');

    /* Records. */
    await progressView('records');
    assert.ok(records.length > 0);
    assert.equal(await page.count('.row-lead.is-star'), Math.min(60, records.length));
    assert.equal(await page.evaluate(() => document.querySelector('.row-lead.is-star').closest('.row').querySelector('.row-title').textContent), EXERCISES[records[records.length - 1].exerciseId].name);
    assert.ok((await page.text('.view-lead')).startsWith(`${records.length} records so far, `));
    await audit('progress-records');
    await progressView('overview');

    // The program shows where every lift now stands.
    await tab('program');
    assert.equal(await page.evaluate(() => document.querySelector('.day .pill.is-on')?.closest('.day').dataset.day), S.nextDay(history).id);
    for (const day of DAYS) {
      assert.deepEqual(
        await page.evaluate((id) => [...document.querySelectorAll(`.day[data-day="${id}"] .slot-target`)].map((el) => el.textContent), day.id),
        S.planDay(history, day).map((p) => (p.exercise.load === 'bodyweight' ? 'Bodyweight' : p.target != null ? `${fmtWeight(p.target)} lb` : 'No target yet')),
      );
    }
    await audit('program-history');
  });

  step('Progress: a swipe to the left or right turns to the next view, with the page under the finger', async () => {
    await tab('progress');
    await progressView('overview');
    await still();
    const y = 420;
    const state = () => page.evaluate(() => ({
      view: window.__app.ui.progress.view,
      shown: [...document.querySelectorAll('.pager .view')].map((el) => el.className.replace(/^view /, '')),
      on: document.querySelector('[data-seg=view] .segment.is-on').dataset.value,
      x: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.pager-track')).transform).m41,
      knob: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('[data-seg=view] .seg-thumb')).transform).m41,
    }));
    const settledOn = async (view) => {
      await page.waitFor((v) => window.__app.ui.progress.view === v && document.querySelectorAll('.pager .view').length === 1, view, { timeout: 5000, what: `Progress to settle on ${view}` });
      await still();
    };
    const rest = await state();
    assert.deepEqual([rest.view, rest.shown, rest.x, rest.knob], ['overview', ['view-overview'], 0, 0]);

    // The finger goes down and moves left: the view follows it, and the next one comes in beside it.
    await drag('.pager', { x: 330, y }, { x: 180, y }, { release: false });
    const held = await state();
    assert.deepEqual(held.shown, ['view-overview', 'view-lifts is-next']);
    assert.ok(held.x < -100 && held.x > -150, `the page has moved ${held.x}px under a finger that moved 150`);
    assert.ok(held.knob > 10, `the knob of the control follows: ${held.knob}px`);
    assert.equal(held.view, 'overview', 'nothing is decided until the finger lifts');
    await lift('.pager', { x: 180, y });
    await settledOn('lifts');
    const turned = await state();
    assert.deepEqual([turned.view, turned.shown, turned.on, turned.x], ['lifts', ['view-lifts'], 'lifts', 0]);
    assert.ok(turned.knob > 60, 'the knob has come to rest on Lifts');

    // Back the other way with a quick flick, which need not go far.
    await drag('.pager', { x: 120, y }, { x: 200, y }, { steps: 4 });
    await settledOn('overview');

    // A slow, short drag is not a turn: the view comes back.
    await drag('.pager', { x: 300, y }, { x: 250, y }, { steps: 5, pause: 60 });
    await settledOn('overview');
    assert.equal((await state()).x, 0);

    // There is nothing before the first view: it gives a little, and comes back.
    await drag('.pager', { x: 100, y }, { x: 300, y }, { release: false });
    const edge = await state();
    assert.deepEqual(edge.shown, ['view-overview', 'view-lifts is-next']);
    assert.ok(edge.x > 20 && edge.x < 70, `at the first view it gave ${edge.x}px to a finger that moved 200`);
    await lift('.pager', { x: 300, y });
    await settledOn('overview');

    // Up and down is the page scrolling, not a turn.
    await drag('.pager', { x: 200, y: 520 }, { x: 214, y: 380 });
    assert.equal(await page.evaluate(async () => (await import('./screens/progress.js')).pagerState()), 'idle');
    assert.deepEqual((await state()).shown, ['view-overview']);

    // A drag that starts on a chart is left to the chart, which is stroked along to read it.
    await progressView('lifts');
    await page.waitFor(() => Boolean(document.querySelector('.view-lifts .plot')), { timeout: 5000, what: 'the lift chart' });
    await still();
    await drag('.view-lifts .plot', { x: 300, y: 400 }, { x: 150, y: 400 });
    assert.deepEqual([(await state()).view, (await state()).shown], ['lifts', ['view-lifts']]);
    assert.equal(await page.count('.view-lifts .chart.has-tip'), 1, 'the chart shows what is under the finger');

    // With Reduce Motion the turn is made at once.
    await page.media({ reduce: true, scheme: 'light' });
    await drag('.pager', { x: 330, y: 300 }, { x: 150, y: 300 });
    await settledOn('training');
    await page.media({ reduce: false, scheme: 'light' });
    await progressView('overview');
  });

  step('motion: the screen that is left moves off behind the app, a sheet can be pulled down, and with Reduce Motion nothing slides', async () => {
    // The glass under the tabs slides to the tab that is opened. For that it has to be the same piece of
    // glass before and after: one that is taken off the page and put back starts afresh, and jumps.
    await tab('today');
    await still();
    const glass = await page.evaluate(() => {
      const piece = document.querySelector('.tab-lozenge');
      const bar = document.querySelector('.tabbar');
      const top = document.getElementById('topbar');
      window.__app.tab('settings');
      const kept = document.querySelector('.tab-lozenge') === piece && document.querySelector('.tabbar') === bar && document.getElementById('topbar') === top;
      // Asking where it is makes the browser work out its style, which is when a transition starts.
      void getComputedStyle(piece).transform;
      return { kept, sliding: document.getAnimations().some((a) => a.transitionProperty === 'transform' && a.effect?.target === piece) };
    });
    assert.deepEqual(glass, { kept: true, sliding: true });
    await waitKey('settings');
    await still();
    const ghosts = () => page.evaluate(() => { const el = document.querySelector('.ghosts'); return el ? { shown: Number(el.dataset.shown), now: Number(el.dataset.now), open: el.shadowRoot !== null } : null; });
    const empty = () => page.waitFor(() => document.querySelector('.ghosts').dataset.now === '0', { timeout: 5000, what: 'the screen that was left to be gone' });
    await empty();
    const before = await ghosts();
    assert.ok(before.shown > 0, 'screens have been passing through the layer behind the app all along');
    assert.equal(before.open, false, 'the layer is closed to the page');

    // Going into a screen, the old one goes behind the app. It is never on the page beside the new one.
    await page.tap('[data-action=equip-bars]');
    const after = await page.evaluate(() => ({
      screens: document.querySelectorAll('main').length,
      key: document.getElementById('screen').dataset.key,
      tabTitles: document.querySelectorAll('#frame .titlebar').length,
      shown: Number(document.querySelector('.ghosts').dataset.shown),
    }));
    assert.deepEqual(after, { screens: 1, key: 'equipment-bars', tabTitles: 0, shown: before.shown + 1 });
    await still();
    await empty();
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal((await ghosts()).shown, before.shown + 2);
    await still();
    await empty();

    // A sheet follows a pull on its handle. Let go after a short pull, it comes back; pulled well down, it closes.
    await tab('program');
    await page.tap('.day[data-day="upper-a"] .slot[data-slot="0"]');
    await sheetOpen();
    await still();
    const top = () => page.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().top);
    const at = await top();
    await drag('.sheet-handle', { x: 200, y: 300 }, { x: 200, y: 330 }, { steps: 3, pause: 60, release: false });
    assert.ok(Math.abs((await top()) - (at + 30)) < 1.5, 'it has moved with the finger');
    await lift('.sheet-handle', { x: 200, y: 330 });
    await still();
    assert.ok(Math.abs((await top()) - at) < 1.5, 'let go after a short pull, it comes back');
    assert.equal(await page.count('.sheet-backdrop.is-open'), 1);
    await drag('.sheet-handle', { x: 200, y: 300 }, { x: 200, y: 560 }, { steps: 6, pause: 30 });
    await sheetsGone();

    // With Reduce Motion a screen is simply replaced: nothing goes into the layer behind.
    await page.media({ reduce: true, scheme: 'light' });
    const quiet = (await ghosts()).shown;
    await tab('settings');
    await page.tap('[data-action=equip-bars]');
    await waitKey('equipment-bars');
    await page.tap('[data-action=back]');
    await waitKey('settings');
    assert.equal((await ghosts()).shown, quiet);
    await page.media({ reduce: false, scheme: 'light' });
  });

  step('a part of a whole too thin for a finger can still be picked, and so can the parts beside it', async () => {
    await tab('progress');
    // The chart is drawn by the app's own code, with one part of a hundredth and one of a fiftieth.
    const picked = await page.evaluate(async () => {
      const { mixBar } = await import('./charts.js');
      const chart = mixBar({
        width: 330, describe: 'A test of thin parts',
        parts: [
          { key: 'progress', label: 'Step Up', value: 97, detail: '97 of 100' },
          { key: 'hold', label: 'Hold', value: 1, detail: '1 of 100' },
          { key: 'miss', label: 'Miss', value: 2, detail: '2 of 100' },
        ],
      });
      document.getElementById('screen').prepend(chart);
      const svg = chart.querySelector('svg');
      const frame = svg.getBoundingClientRect();
      const [wide, thin, last] = [...svg.querySelectorAll('.mix-seg')].map((el) => el.getBoundingClientRect());
      const touch = (x) => {
        svg.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: frame.top + frame.height / 2, bubbles: true, pointerType: 'touch' }));
        return chart.querySelector('.tip span').textContent;
      };
      const out = {
        widths: [wide.width, thin.width, last.width].map(Math.round),
        height: Math.round(frame.height),
        farFromThin: touch(wide.left + 30),
        onThin: touch(thin.left + thin.width / 2),
        besideThin: touch(thin.left - 14),
        onLast: touch(last.right - 2),
      };
      chart.remove();
      return out;
    });
    assert.ok(picked.widths[1] < 12 && picked.widths[2] < 16, `the thin parts are ${picked.widths[1]} and ${picked.widths[2]} px wide`);
    assert.ok(picked.height >= 44, 'the bar is a finger high to touch');
    assert.deepEqual(
      { farFromThin: picked.farFromThin, onThin: picked.onThin, besideThin: picked.besideThin, onLast: picked.onLast },
      { farFromThin: 'Step Up', onThin: 'Hold', besideThin: 'Hold', onLast: 'Miss' },
    );
  });

  step('dark mode and Reduce Motion: the same screens, still sound', async () => {
    await page.media({ reduce: true, scheme: 'dark' });
    await tab('today');
    const colours = await page.evaluate(() => ({ page: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor }));
    assert.deepEqual(colours, { page: 'rgb(0, 0, 0)', body: 'rgb(0, 0, 0)' });
    await audit('today-dark');
    await tab('progress');
    await audit('progress-dark');
    await tab('program');
    await page.tap('.day[data-day="upper-a"] .slot[data-slot="0"]');
    await sheetOpen();
    await audit('program-sheet-dark');
    await page.tap('.sheet [data-action=cancel]');
    await sheetsGone();
    await tab('settings');
    await audit('settings-dark');
    await page.media({ reduce: false, scheme: 'light' });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(242, 242, 247)');
  });

  step('a notch and a home indicator: the content keeps clear of both', async (t) => {
    const can = await page.safeArea({ top: 62, bottom: 34, left: 0, right: 0 });
    if (!can) { t.skip('this browser cannot pretend to have a notch'); return; }
    await tab('today');
    const boxes = await page.evaluate(() => ({
      titleTop: document.querySelector('.titlebar').getBoundingClientRect().top,
      tabLabelBottom: document.querySelector('.tab-label').getBoundingClientRect().bottom,
      height: window.innerHeight,
    }));
    await shot('today-safe-area');

    // A screen with a bar of its own: the bar starts at the very top, its buttons below the notch, the content below the bar.
    await tab('settings');
    await page.tap('[data-action=equip-bars]');
    await waitKey('equipment-bars');
    const pushed = () => page.evaluate(() => {
      const main = document.getElementById('screen');
      const bar = document.querySelector('.navbar').getBoundingClientRect();
      const back = document.querySelector('.navbar [data-action=back]').getBoundingClientRect();
      const first = main.querySelector('.section').getBoundingClientRect();
      return { barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom), backTop: Math.round(back.top), contentTop: Math.round(first.top) };
    });
    // What is in the bar arrives with its screen: it is measured once it has.
    await still();
    const atRest = await pushed();
    await shot('equipment-safe-area');
    await page.evaluate(() => { document.getElementById('screen').scrollTop = 240; });
    const scrolled = await pushed();
    await page.tap('[data-action=back]');
    await waitKey('settings');

    await page.safeArea({ top: 0, bottom: 0, left: 0, right: 0 });
    assert.ok(boxes.titleTop >= 62, `the title starts at ${boxes.titleTop}`);
    assert.ok(boxes.tabLabelBottom <= boxes.height - 34, `the tab labels end at ${boxes.tabLabelBottom} of ${boxes.height}`);
    assert.equal(atRest.barTop, 0, 'the bar of a pushed screen starts at the top of the screen');
    assert.ok(atRest.backTop >= 62, `the Back button starts at ${atRest.backTop}`);
    assert.ok(atRest.contentTop >= atRest.barBottom, `the content starts at ${atRest.contentTop}, under a bar that ends at ${atRest.barBottom}`);
    assert.deepEqual({ barTop: scrolled.barTop, backTop: scrolled.backTop }, { barTop: 0, backTop: atRest.backTop }, 'the bar stays where it is when the screen scrolls');
  });

  step('on an iPhone’s Home Screen: the strip at the top that iOS fades is left empty', async () => {
    // There the page is laid out below the status bar, with no inset of its own, and iOS (26.1 and
    // later) lays a fade over its first few pixels. No browser here draws that fade. What can be
    // checked is that the app leaves the strip empty when the phone says where it is, which it
    // does through navigator.standalone: only iOS has that.
    const STRIP = 20;
    const onHomeScreen = (yes) => page.evaluate((on) => { window.__app.homeScreen = on ? 'ios' : null; window.__app.standalone = on; window.__app.render(); }, yes);
    // The highest thing drawn at rest: the content of the screen, and whatever the bar holds.
    const highest = () => page.evaluate(() => {
      const drawn = [...document.querySelectorAll('#screen > *, #topbar .nav-back, #topbar .nav-action')]
        .filter((el) => el.getClientRects().length > 0);
      return Math.round(Math.min(...drawn.map((el) => el.getBoundingClientRect().top)));
    });
    const firstLine = () => page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.titlebar-text').firstElementChild);
      return Math.round(range.getBoundingClientRect().top);
    });
    // A tab comes back as far down as it was left. What is measured here is the screen at its top.
    const atTop = async (id) => {
      await tab(id);
      await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; });
      await still();
    };

    await atTop('today');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.home ?? null), null, 'in a browser the page is not marked');
    const inBrowser = { highest: await highest(), line: await firstLine() };
    assert.equal(inBrowser.highest, 0, 'in a browser the screen starts at the top');

    await onHomeScreen(true);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.home), 'ios');
    for (const id of ['today', 'program', 'progress', 'settings']) {
      await atTop(id);
      assert.ok(await highest() >= STRIP, `${id}: the screen starts at ${await highest()}`);
      // Words need more room than a box does: the first line is clear of the strip by a margin.
      assert.ok(await firstLine() >= STRIP + 8, `${id}: the first line starts at ${await firstLine()}`);
    }
    await atTop('today');
    assert.equal(await firstLine(), inBrowser.line + STRIP, 'the date is exactly that much lower than in a browser');
    await audit('today-home-screen');

    // A screen with a bar: its buttons are clear of the strip too, and the content is still below the bar.
    await atTop('settings');
    await page.tap('[data-action=equip-bars]');
    await waitKey('equipment-bars');
    await still();
    const pushed = await page.evaluate(() => {
      const bar = document.querySelector('.navbar').getBoundingClientRect();
      const back = document.querySelector('.navbar [data-action=back]').getBoundingClientRect();
      const first = document.querySelector('#screen .section').getBoundingClientRect();
      return { barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom), backTop: Math.round(back.top), contentTop: Math.round(first.top) };
    });
    assert.equal(pushed.barTop, 0, 'the fade behind the bar still starts at the very top');
    assert.ok(pushed.backTop >= STRIP, `the Back button starts at ${pushed.backTop}`);
    assert.ok(pushed.contentTop >= pushed.barBottom, `the content starts at ${pushed.contentTop}, under a bar that ends at ${pushed.barBottom}`);
    await audit('equipment-home-screen');
    await page.tap('[data-action=back]');
    await waitKey('settings');

    // A workout, where the bar holds the title, the time and a button.
    await atTop('today');
    await page.tap('[data-action=start]');
    await waitKey('workout');
    await still();
    assert.ok(await highest() >= STRIP, `the workout starts at ${await highest()}`);
    await audit('workout-home-screen');
    // Nothing is ticked, so finishing only asks whether to drop it.
    await page.tap('[data-action=finish-top]');
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('today');
    await sheetsGone();

    await onHomeScreen(false);
    await atTop('today');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.home ?? null), null);
    assert.deepEqual({ highest: await highest(), line: await firstLine() }, inBrowser, 'and in a browser everything is where it was');
  });

  step('a workout left for hours waits on Today instead of opening itself', async () => {
    const old = clone(history);
    const started = Date.now() - 7 * 60 * 60 * 1000;
    S.startSession(old, iso(started));
    S.toggleSet(old, 0, 0, started + 60000);
    await tab('settings');
    await page.chooseFiles('[data-action=import]', [await backupFile('old-workout.json', old)]);
    await sheetOpen();
    await page.tap('.sheet [data-action=confirm]');
    await toastText('Backup restored');
    // A backup carries a workout in progress with it.
    assert.deepEqual(await stored(), clone(old));
    await page.reload();
    await waitKey('today');
    assert.equal(await page.text('.next .card-label'), 'In Progress');
    await page.tap('[data-action=resume]');
    await waitKey('workout');
    assert.match(await page.text('.navbar-sub'), /^7:0\d:\d\d \u00b7 1 of \d+ sets$/);
    await audit('workout-hours-old');
    await page.tap('[data-action=discard]');
    assert.equal(await sheetOpen(), 'Discard this workout?');
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('today');
    await toastText('Workout discarded');
    assert.deepEqual(await stored(), history);
  });

  step('offline: with the server gone, the app reloads and a whole workout is logged', async () => {
    await page.waitFor((name) => Boolean(navigator.serviceWorker.controller) && caches.keys().then((names) => names.includes(name)), `workout-tracker-${APP_VERSION}`, { timeout: 15000, what: 'the service worker to hold the app' });
    await server.stop();
    const mark = browser.requests.length;

    await page.reload();
    await waitKey('today');
    // Any address inside the app opens it.
    await page.goto(`${appUrl}index.html?opened=offline`);
    await waitKey('today');
    assert.equal(await page.text('.next-name'), S.nextDay(history).name);

    const expectedDoc = clone(history);
    await page.tap('[data-action=start]');
    await waitKey('workout');
    S.startSession(expectedDoc, iso(Date.now()));
    await audit('offline-workout');
    await tickEverything();
    expectedDoc.activeSession.entries.forEach((entry, ei) => entry.sets.forEach((_, si) => S.toggleSet(expectedDoc, ei, si, Date.now())));
    await page.tap('[data-action=finish]');
    await waitKey('summary-');
    const logged = S.finishSession(expectedDoc, iso(Date.now()));

    // The fourth workout since the last backup asks for one.
    assert.equal(await page.text('.banner .banner-title'), 'Time for a Backup');
    await audit('offline-summary');
    await page.tap('[data-action=summary-done]');
    await waitKey('today');

    await page.reload();
    await waitKey('today');
    const doc = await stored();
    assert.equal(doc.sessions.length, history.sessions.length + 1);
    assert.deepEqual(decided(doc.sessions[doc.sessions.length - 1]), decided(logged));
    assert.deepEqual(doc.exercises, clone(expectedDoc.exercises));
    history = doc;

    // Nothing the app needed came from the network: the only thing that may fail is the look for a newer worker.
    const failures = browser.requests.slice(mark).filter((request) => request.failed && !/\/sw\.js$/.test(new URL(request.url).pathname));
    assert.deepEqual(failures.map((request) => `${request.url} (${request.failed})`), []);
  });

  step('update: a half-published version is refused; a full one waits for the workout to end, then installs when asked', async () => {
    const worker = (await readFile(fileURLToPath(new URL('../../sw.js', import.meta.url)), 'utf8')).replace(`const VERSION = '${APP_VERSION}'`, `const VERSION = '${NEXT_VERSION}'`);
    assert.ok(worker.includes(`const VERSION = '${NEXT_VERSION}'`));
    const version = `export const APP_VERSION = '${NEXT_VERSION}';\n`;
    const cachesNow = () => page.evaluate(() => caches.keys());
    const waiting = () => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => Boolean(reg && reg.waiting)));
    // Follow each new worker the browser finds, from "installing" to wherever it ends. A browser also
    // looks for a new worker by itself now and then, so how many it has found by a given moment is
    // not fixed: what is checked is where they ended up.
    const allRefused = () => page.waitFor(() => window.__found.length > 0 && window.__found.every((entry) => entry.state === 'redundant'), { timeout: 20000, what: 'the half-published worker to be refused' });
    const foundSoFar = () => page.evaluate(() => window.__found.map((entry) => entry.state).join(', ') || 'none');
    // Ask for the update, as the owner would, until the complete version has been fetched and is waiting.
    // The browser may also have found it by itself; the row to ask with is there only until it has.
    const fetched = () => page.evaluate(() => window.__found.some((entry) => entry.state === 'installed'));
    const checkUntilInstalled = async () => {
      for (let asked = 0; ; asked++) {
        if (await fetched()) return asked;
        if (asked >= 4) throw new Error(`The complete version was not fetched after ${asked} checks (workers found: ${await foundSoFar()})`);
        if (await page.count('[data-action=check-update]')) await page.tap('[data-action=check-update]', { timeout: 3000 }).catch(() => {});
        await page.waitFor(() => window.__found.some((entry) => entry.state === 'installed'), { timeout: 5000, what: 'the complete new worker to be installed' }).catch(() => {});
      }
    };

    // A workout is in progress throughout.
    server = await startServer({ port, base: BASE, offline: true, files: { 'sw.js': worker } });
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => {
      window.__sameLoad = true;
      window.__found = [];
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        const entry = { state: worker.state };
        window.__found.push(entry);
        worker.addEventListener('statechange', () => { entry.state = worker.state; });
      });
      return true;
    }));
    await page.tap('[data-action=start]');
    await waitKey('workout');
    await page.tap('.ex.is-open .set[data-set="0"] .check');
    await page.waitFor(() => document.querySelector('.ex.is-open .check.is-done'));
    await page.tap('[data-action=back]');
    await waitKey('today');

    // The new worker is published but the files are still the old ones: it must not install.
    await tab('settings');
    await page.tap('[data-action=check-update]');
    await allRefused();
    assert.equal(await waiting(), false);
    assert.deepEqual(await cachesNow(), [`workout-tracker-${APP_VERSION}`]);
    assert.equal(await page.count('[data-action=update]'), 0);

    // Now the whole version is there.
    await server.stop();
    server = await startServer({ port, base: BASE, offline: true, files: { 'sw.js': worker, 'version.js': version } });
    const asked = await checkUntilInstalled();
    if (asked !== 1) console.log(`The complete version was fetched ${asked ? `on check ${asked}` : 'by the browser itself, before it was asked for'} (workers found: ${await foundSoFar()})`);
    assert.equal(await waiting(), true);
    await page.waitFor(() => Boolean(document.querySelector('[data-action=update]')), { timeout: 5000, what: 'the Update button' });
    assert.equal(await page.evaluate(() => document.querySelector('[data-action=update]').disabled), true);
    assert.ok((await page.text('#screen')).includes('Finish your workout first'));
    assert.equal(await rowValue('Version'), APP_VERSION);
    await audit('settings-update-waiting');

    // Asking anyway does nothing while the workout is open, and nothing reloads.
    await page.evaluate(() => { window.__app.applyUpdate(); });
    await toastText('Finish your workout first');
    await sleep(500);
    assert.equal(await page.evaluate(() => window.__sameLoad === true), true, 'the page did not reload during the workout');
    assert.equal(await waiting(), true);
    await tab('today');
    assert.equal(await page.count('[data-action=update]'), 0, 'no update prompt on Today during a workout');

    // Finish the workout: now Today offers the update.
    await page.tap('[data-action=resume]');
    await waitKey('workout');
    await page.tap('[data-action=finish-top]');
    assert.match(await sheetOpen(), /^Finish with \d+ sets not done\?$/);
    await page.tap('.sheet [data-action=confirm]');
    await waitKey('summary-');
    await page.tap('[data-action=summary-done]');
    await waitKey('today');
    assert.equal(await page.evaluate(() => window.__sameLoad === true), true);
    const before = await stored();
    assert.equal(before.sessions.length, history.sessions.length + 1);
    await page.waitFor(() => Boolean(document.querySelector('.banner [data-action=update]')), { timeout: 5000, what: 'the update prompt on Today' });
    assert.equal(await page.text('.banner .banner-title'), 'Update Ready');
    await audit('today-update-ready');

    await page.tap('.banner [data-action=update]');
    await page.waitFor(() => window.__sameLoad !== true && document.readyState === 'complete' && Boolean(document.getElementById('screen')) && Boolean(window.__app), { timeout: 15000, what: 'the app to restart on the new version' });
    await waitKey('today');
    assert.deepEqual(await stored(), before, 'the log is untouched by the update');
    await tab('settings');
    assert.equal(await rowValue('Version'), NEXT_VERSION);
    await page.waitFor((name) => caches.keys().then((names) => names.length === 1 && names[0] === name), `workout-tracker-${NEXT_VERSION}`, { timeout: 8000, what: 'the old saved copy to be removed' });
    assert.equal(await page.count('[data-action=update]'), 0);
    await page.tap('[data-action=check-update]');
    await toastText(`Version ${NEXT_VERSION} is the latest`);
  });

  step('no request ever left the app\u2019s own address, and the page reported no errors', async () => {
    // Requests made by the page under test and by the app's service worker.
    const ours = browser.requests.filter((request) => request.page || (request.from === 'service_worker' && request.owner.startsWith(`${origin}/`)));
    const outside = ours.filter((request) => {
      if (request.url.startsWith('data:') || request.url.startsWith('about:')) return false;
      if (request.url.startsWith('blob:')) return !request.url.startsWith(`blob:${origin}/`);
      return new URL(request.url).origin !== origin;
    });
    assert.deepEqual(outside.map((request) => `${request.from}: ${request.url}`), []);
    // The recorder really was listening: to the page and, where the engine reports them, to the service worker.
    // (What the worker may ask for is also fixed by a unit test on sw.js itself.)
    assert.ok(ours.filter((request) => request.page).length > 20, 'the page\u2019s requests were recorded');
    if (browser.seesWorkers) assert.ok(ours.some((request) => request.from === 'service_worker' && /\/styles\.css\?v=/.test(request.url)), 'the service worker\u2019s requests were recorded');
    // While the server was gone, looking for a newer worker fails. Nothing else may.
    assert.deepEqual(browser.problems.filter((text) => !/sw\.js/.test(text)), []);
  });

  // Last, and on its own, so that it reports whatever the steps before it found, even when one of them failed.
  test('every screen fits the phone: nothing off the side, controls at least 44 by 44, text fields at 16 px or more', () => {
    auditsReported = true;
    assert.deepEqual(auditFindings, [], `\n  ${auditFindings.join('\n  ')}`);
  });
});
