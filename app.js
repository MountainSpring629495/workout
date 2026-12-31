/**
 * The app shell: state, saving, navigation, the rest timer, the sound cue,
 * the screen wake lock and the service worker.
 *
 * Nothing here talks to a server. The only requests the page ever makes are
 * for its own files, and the Content Security Policy in index.html enforces it.
 */

import { h, morph, icon, closeAllSheets, toast, flip } from './ui.js';
import * as store from './storage.js';
import * as S from './session.js';
import { defaultDoc } from './model.js';
import { DEFAULT_TINT, isTint, isIcon, iconFile } from './themes.js';
import { fmtClock } from './format.js';
import { navBar } from './screens/parts.js';
import { APP_VERSION } from './version.js';
import { setupScreen } from './screens/setup.js';
import { todayScreen } from './screens/today.js';
import { workoutScreen } from './screens/workout.js';
import { summaryScreen } from './screens/summary.js';
import { progressScreen, historyScreen, resetPager } from './screens/progress.js';
import { liftScreen } from './screens/lift.js';
import { themeScreen, appIconScreen, installScreen } from './screens/appearance.js';
import { profileScreen } from './screens/profile.js';
import { programScreen } from './screens/program.js';
import { builderScreen } from './screens/builder.js';
import { libraryScreen } from './screens/library.js';
import { settingsScreen, equipmentScreen, exportBackup } from './screens/settings.js';

const TABS = [
  { id: 'today', label: 'Today', icon: 'today', screen: todayScreen },
  { id: 'progress', label: 'Progress', icon: 'progress', screen: progressScreen },
  { id: 'program', label: 'Program', icon: 'program', screen: programScreen },
  { id: 'settings', label: 'Settings', icon: 'settings', screen: settingsScreen },
];

/** Screens pushed on top of a tab. */
const ROUTES = {
  workout: workoutScreen,
  summary: summaryScreen,
  equipment: equipmentScreen,
  theme: themeScreen,
  appicon: appIconScreen,
  profile: profileScreen,
  builder: builderScreen,
  library: libraryScreen,
  lift: liftScreen,
  history: historyScreen,
};

/** The screens that can be opened before set-up is finished: a program of the owner's own is built there too. */
const SETUP_ROUTES = new Set(['builder', 'library']);

/** A workout opened again within this time comes straight back; an older one waits on Today. */
const REOPEN_WITHIN_MS = 6 * 60 * 60 * 1000;

const freshUi = () => ({
  tab: 'today',
  stack: [],
  enter: null,
  enterUntil: 0,
  setupStep: 0,
  // In a browser, the screen that says how to add the app to the Home Screen, with the choice of icon.
  install: false,
  cuesOpen: {},
  progress: { view: 'overview', exerciseId: null, metric: 'e1rm', range: '12w', dayId: null, load: 'sets', table: {} },
  dumbbellForm: null,
  // What the exercise library is narrowed to: what was typed, and one muscle group or none.
  library: { query: '', group: null },
});

const isField = (el) => Boolean(el) && /^(INPUT|TEXTAREA)$/.test(el.tagName);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ */
/* Saving                                                              */
/* ------------------------------------------------------------------ */

let saveChain = Promise.resolve();
let saveQueued = false;

function enqueue(work) {
  saveChain = saveChain.then(work).then(() => {
    if (!app.storage.ok) {
      app.storage.ok = true;
      app.storage.error = null;
      render();
    }
  }, (error) => {
    app.storage.ok = false;
    app.storage.error = error && error.name === 'QuotaExceededError'
      ? 'This phone has no room left to store the log. Free some space, then change anything to try again.'
      : 'Your last change could not be stored on this phone. Export a backup from Settings if you can.';
    render();
  });
  return saveChain;
}

/** Write the document. Changes made while a write is waiting share that write. */
function persist() {
  if (saveQueued) return saveChain;
  saveQueued = true;
  return enqueue(() => {
    saveQueued = false;
    return store.save(app.doc);
  });
}

async function refreshStorage(request = false) {
  Object.assign(app.storage, await store.storageStatus({ request }));
  render();
}

/* ------------------------------------------------------------------ */
/* Sound: one short chime when a rest ends                             */
/* ------------------------------------------------------------------ */

const sound = {
  ctx: null,
  playedFor: null,

  /** Must run inside a tap, which is the only time iOS lets audio start. */
  unlock() {
    if (!app.doc.settings.timerSound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this.ctx) {
        // "ambient" mixes with music from other apps and follows the silent switch.
        if (navigator.audioSession) { try { navigator.audioSession.type = 'ambient'; } catch { /* not settable */ } }
        this.ctx = new Ctx();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { /* no sound on this device */ }
  },

  chime() {
    const ctx = this.ctx;
    if (!ctx || !app.doc.settings.timerSound) return;
    const play = () => {
      const start = ctx.currentTime + 0.03;
      for (const [frequency, at] of [[880, 0], [1318.5, 0.17]]) {
        const tone = ctx.createOscillator();
        const level = ctx.createGain();
        tone.type = 'sine';
        tone.frequency.value = frequency;
        level.gain.setValueAtTime(0.0001, start + at);
        level.gain.exponentialRampToValueAtTime(0.28, start + at + 0.02);
        level.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.34);
        tone.connect(level);
        level.connect(ctx.destination);
        tone.start(start + at);
        tone.stop(start + at + 0.36);
      }
    };
    try {
      if (ctx.state === 'running') play();
      else ctx.resume().then(play).catch(() => {});
    } catch { /* stay silent */ }
  },

  /** After the app comes back to the front, the audio may need restarting. */
  wake() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  },
};

/* ------------------------------------------------------------------ */
/* Screen wake lock: keep the display on during a workout              */
/* ------------------------------------------------------------------ */

const wake = {
  lock: null,
  wanted: false,
  asking: false,

  async want(wanted) {
    this.wanted = wanted;
    if (!('wakeLock' in navigator)) return;
    if (!wanted) {
      const lock = this.lock;
      this.lock = null;
      if (lock) lock.release().catch(() => {});
      return;
    }
    if (this.lock || this.asking || document.visibilityState !== 'visible') return;
    this.asking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { if (this.lock === lock) this.lock = null; });
      if (this.wanted) this.lock = lock; else lock.release().catch(() => {});
    } catch { /* the phone said no; the workout carries on */ }
    this.asking = false;
  },
};

/* ------------------------------------------------------------------ */
/* The app object the screens work with                                */
/* ------------------------------------------------------------------ */

const app = {
  version: APP_VERSION,
  doc: defaultDoc(),
  ui: freshUi(),
  storage: { ok: true, error: null, supported: true, persisted: null, usage: null, recovered: false, damaged: false },
  sw: { supported: 'serviceWorker' in navigator, ready: false, waiting: false, reloading: false, reg: null },
  standalone: false,
  /** 'ios' when the phone itself says the app was opened from its Home Screen; otherwise null. */
  homeScreen: null,

  /** The clock. Tests replace it to move time. */
  now: () => Date.now(),

  /** Change the document, save it, redraw. Returns what `fn` returns. */
  update(fn) {
    const result = fn(app.doc);
    persist();
    render();
    return result;
  },

  /** Change something that is only on screen, then redraw. */
  view(fn) {
    const result = fn(app.ui);
    render();
    return result;
  },

  render,

  /** Resolves when every change so far has been written. */
  idle: () => saveChain,

  /** Say how the next screen arrives: 'push', 'pop', 'tab', or 'tab-next' and 'tab-prev' for a tab to the right or the left. */
  entering(kind) {
    app.ui.enter = kind;
    app.ui.enterUntil = performance.now() + 520;
  },

  go(route) {
    app.ui.stack.push(route);
    app.entering('push');
    render();
  },

  back() {
    app.ui.stack.pop();
    app.entering('pop');
    render();
  },

  home(tab = 'today') {
    app.ui.stack = [];
    app.ui.tab = tab;
    app.entering('pop');
    render();
  },

  tab(id) {
    const pushed = app.ui.stack.length > 0;
    if (app.ui.tab === id && !pushed) {
      const main = document.getElementById('screen');
      if (main) main.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    const order = (tab) => TABS.findIndex((t) => t.id === tab);
    app.entering(app.ui.tab === id ? 'pop' : order(id) > order(app.ui.tab) ? 'tab-next' : 'tab-prev');
    app.ui.stack = [];
    app.ui.tab = id;
    render();
    if (id === 'settings') refreshStorage();
  },

  afterSetup() {
    app.ui.tab = 'today';
    app.ui.stack = [];
    app.ui.setupStep = 0;
    render();
    refreshStorage(true);
  },

  startWorkout() {
    sound.unlock();
    if (!app.doc.activeSession) {
      app.update((doc) => { S.startSession(doc, new Date(app.now()).toISOString()); });
    }
    app.openWorkout();
  },

  openWorkout() {
    sound.unlock();
    app.ui.stack = [{ name: 'workout' }];
    app.entering('push');
    render();
  },

  toggleSet(entryIndex, setIndex) {
    sound.unlock();
    // Finishing an exercise opens the next one: the list slides to its new order.
    const result = flip('.ex[data-key]', () => app.update((doc) => S.toggleSet(doc, entryIndex, setIndex, app.now())));
    if (result.allDone) revealFinish();
    return result;
  },

  finishWorkout() {
    let session = null;
    app.update((doc) => {
      session = S.finishSession(doc, new Date(app.now()).toISOString());
      app.ui.tab = 'today';
      app.ui.stack = session ? [{ name: 'summary', id: session.id, fresh: true }] : [];
      app.entering(session ? 'push' : 'pop');
    });
    return session;
  },

  discardWorkout() {
    app.update((doc) => {
      S.discardSession(doc);
      app.ui.tab = 'today';
      app.ui.stack = [];
      app.entering('pop');
    });
    toast('Workout discarded');
  },

  extendRest(seconds) {
    app.update((doc) => S.extendRest(doc, seconds));
  },

  skipRest() {
    app.update((doc) => S.clearRest(doc));
  },

  /** Play the chime once, so the owner can hear what the setting does. */
  previewSound() {
    sound.unlock();
    sound.chime();
  },

  exportBackup: () => exportBackup(app),

  /** Replace everything with an imported backup. The old document stays as the previous copy. */
  replaceDoc(doc) {
    closeAllSheets();
    app.doc = S.repairDoc(doc);
    const tab = app.ui.tab;
    app.ui = freshUi();
    app.ui.tab = tab;
    Object.assign(app.storage, { recovered: false, damaged: false });
    persist();
    render();
    refreshStorage();
  },

  /** Remove every workout, target and setting, and start setup again. */
  eraseAll() {
    closeAllSheets();
    app.doc = defaultDoc();
    app.ui = freshUi();
    Object.assign(app.storage, { recovered: false, damaged: false });
    enqueue(() => store.replaceAll(app.doc));
    render();
    toast('All data erased');
  },

  /** Switch to a downloaded update. Never during a workout. */
  applyUpdate() {
    if (app.doc.activeSession) { toast('Finish your workout first'); return; }
    const waiting = app.sw.reg && app.sw.reg.waiting;
    if (!waiting) { app.sw.waiting = false; render(); return; }
    app.sw.reloading = true;
    saveChain.then(() => waiting.postMessage('skip-waiting'));
  },

  async checkForUpdate() {
    const reg = app.sw.reg;
    if (!reg) { toast('Updates are not available in this browser'); return; }
    try {
      await reg.update();
    } catch {
      toast('Could not check. You may be offline.');
      return;
    }
    if (reg.waiting) toast('Update ready');
    else if (reg.installing) toast('Downloading an update');
    else toast(`Version ${APP_VERSION} is the latest`);
  },

  /** Width available to a chart inside a card: the frame, less the page's margins and the card's own. */
  chartWidth() {
    const frame = document.getElementById('frame');
    return Math.max(240, Math.min(frame ? frame.clientWidth : 402, 560) - 72);
  },
};

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

let root = null;
let shownKey = null;
let shownOpen = null;
const scrollMemo = new Map();

function errorScreen(error) {
  return {
    key: 'error',
    body: h('div', { class: 'empty' },
      h('h1', { class: 'title' }, 'Something Went Wrong'),
      h('p', { class: 'lead' }, 'This screen could not be shown. Your log is still stored on this phone.'),
      h('p', { class: 'fineprint' }, String((error && error.message) || error)),
      h('div', { class: 'footer-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { app.ui = freshUi(); render(); } }, 'Back to Today'),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => app.exportBackup() }, 'Export Backup'))),
  };
}

function currentScreen() {
  const { doc, ui } = app;
  if (ui.install && !app.standalone) return { id: 'install', tabs: false, screen: installScreen(app) };
  const top = ui.stack[ui.stack.length - 1];
  if (!doc.setupComplete && !(top && SETUP_ROUTES.has(top.name))) return { id: 'setup', tabs: false, screen: setupScreen(app) };
  if (top && ROUTES[top.name]) {
    // A workout has the screen to itself, and so do the summary of one just finished and the library while
    // exercises are being picked from it. Anything else keeps the tab bar, once there is one.
    const alone = top.name === 'workout' || (top.name === 'summary' && top.fresh) || (top.name === 'library' && top.pick);
    const tabs = doc.setupComplete && !alone;
    return { id: top.name, tabs, screen: ROUTES[top.name](app, top) };
  }
  const tab = TABS.find((t) => t.id === ui.tab) || TABS[0];
  return { id: tab.id, tabs: true, screen: tab.screen(app) };
}

function tabBar() {
  const active = Boolean(app.doc.activeSession);
  // Which tab is open is marked by a piece of glass behind it, which slides to the next one: --tab is where it sits.
  const at = Math.max(0, TABS.findIndex((tab) => tab.id === app.ui.tab));
  return h('nav', { class: 'tabbar', key: 'tabbar', 'aria-label': 'Sections', style: { '--tab': String(at) } },
    h('span', { class: 'tab-lozenge', 'aria-hidden': 'true' }),
    TABS.map((tab) => {
      const on = tab.id === app.ui.tab;
      return h('button', {
        class: `tab${on ? ' is-on' : ''}`, type: 'button', 'aria-current': on ? 'page' : null,
        dataset: { tab: tab.id }, onclick: () => app.tab(tab.id),
      },
      h('span', { class: 'tab-icon' }, icon(tab.icon, 26), tab.id === 'today' && active ? h('span', { class: 'tab-dot', role: 'img', 'aria-label': 'Workout in progress' }) : null),
      h('span', { class: 'tab-label' }, tab.label));
    }));
}

/** Bring the open exercise to the top of the list, under the bar. */
function revealOpenCard(smooth) {
  const main = document.getElementById('screen');
  const card = main && main.querySelector('.ex.is-open');
  if (!card) return;
  const bar = document.getElementById('topbar');
  const top = main.scrollTop + card.getBoundingClientRect().top - main.getBoundingClientRect().top - (bar ? bar.offsetHeight : 0) - 12;
  main.scrollTo({ top: Math.max(0, top), behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
}

function revealFinish() {
  const main = document.getElementById('screen');
  if (main) main.scrollTo({ top: main.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/**
 * The content scrolls under whatever floats at the bottom, so the scrolling
 * area has to end that much higher for its last line to come clear. The
 * height is passed to the styles as --dock. It is set on the frame, which is
 * never redrawn.
 */
function noteDock() {
  const dock = document.getElementById('dock');
  const height = `${dock ? dock.offsetHeight : 0}px`;
  const frame = document.getElementById('frame');
  if (frame && frame.style.getPropertyValue('--dock') !== height) frame.style.setProperty('--dock', height);
}

/**
 * A tab has its title in large type at the top of the page. Once that has
 * scrolled away under the status area, the bar shows it small, as the phone's
 * own apps do. Noted on the frame, like --dock.
 */
function noteScroll() {
  const main = document.getElementById('screen');
  const frame = document.getElementById('frame');
  if (frame) frame.classList.toggle('is-scrolled', Boolean(main) && main.scrollTop > 46);
}

/**
 * The theme is an attribute on the page, and the styles do the rest. The icon
 * is the one the page names for the Home Screen: the phone reads it when the
 * app is added there, and not again.
 */
function applyAppearance() {
  const look = app.doc.settings.appearance || {};
  const tint = isTint(look.tint) ? look.tint : DEFAULT_TINT;
  const page = document.documentElement;
  if (page.dataset.tint !== tint) page.dataset.tint = tint;
  const link = document.querySelector('link[rel="apple-touch-icon"]');
  const file = iconFile(look.icon);
  if (link && link.getAttribute('href') !== file) link.setAttribute('href', file);
  // On an iPhone's Home Screen, iOS lays a fade of its own over the top of the page.
  // The page says where it is, and the styles keep the top of every screen clear of it.
  if (app.homeScreen) {
    if (page.dataset.home !== app.homeScreen) page.dataset.home = app.homeScreen;
  } else if (page.dataset.home !== undefined) {
    delete page.dataset.home;
  }
}

/*
 * The screen that is being left. It does not just vanish: it moves off as the
 * new one arrives (see "Motion" in the styles). To do that it is taken off
 * the page and put in a layer of its own behind the app. That layer is a
 * closed tree, given the page's own styles, so nothing that looks for
 * something on the page (a tap, a test, the app itself) ever finds the old
 * screen there.
 */
const ghosts = {
  root: null,
  host: null,
  failed: false,
  count: 0,

  layer() {
    if (this.root || this.failed) return this.root;
    try {
      const host = h('div', { class: 'ghosts', 'aria-hidden': 'true' });
      const shadow = host.attachShadow({ mode: 'closed' });
      const sheet = new CSSStyleSheet();
      const rules = [];
      for (const styles of document.styleSheets) for (const rule of styles.cssRules) rules.push(rule.cssText);
      sheet.replaceSync(rules.join('\n'));
      shadow.adoptedStyleSheets = [sheet];
      document.getElementById('frame').append(host);
      this.root = shadow;
      this.host = host;
    } catch {
      // A browser that cannot do this shows the new screen arriving, and nothing of the old one.
      this.failed = true;
    }
    return this.root;
  },

  show(screen, kind, scrollTop) {
    const layer = this.layer();
    if (!layer) return;
    screen.removeAttribute('id');
    for (const el of screen.querySelectorAll('[id]')) el.removeAttribute('id');
    screen.setAttribute('class', `${screen.getAttribute('class').replace(/\benter-\S+/g, '').trim()} screen-ghost leave-${kind}`);
    screen.inert = true;
    layer.replaceChildren(screen);
    // Taken off the page and put back, it would be at its top again.
    screen.scrollTop = scrollTop;
    // The layer cannot be looked into, so it says what it holds: how many screens have passed through it, and how many are there now.
    const note = () => { this.host.dataset.shown = String(this.count); this.host.dataset.now = String(layer.childElementCount); };
    this.count += 1;
    this.host.dataset.last = screen.dataset.key || '';
    note();
    const gone = () => { if (screen.parentNode === layer) { screen.remove(); note(); } };
    screen.addEventListener('animationend', (event) => { if (event.target === screen) gone(); });
    setTimeout(gone, 800);
  },
};

function render() {
  if (!root) return;
  applyAppearance();
  let view;
  try {
    view = currentScreen();
  } catch (error) {
    console.error(error);
    view = { id: 'error', tabs: false, screen: errorScreen(error) };
  }
  const { screen } = view;
  const key = screen.key || view.id;
  if (view.id !== 'progress') resetPager();
  const entering = app.ui.enter && app.ui.enterUntil > performance.now() ? app.ui.enter : null;

  const live = document.getElementById('screen');
  const scrolled = live ? live.scrollTop : 0;
  if (live && shownKey != null) scrollMemo.set(shownKey, scrolled);
  const changed = key !== shownKey;

  // What floats at the bottom, over the content: a screen's own actions, the tab bar, or both.
  const dock = screen.bottom || view.tabs
    ? h('div', { class: 'dock', id: 'dock', key: 'dock' },
      screen.bottom ? h('div', { class: `bottom bottom-${view.id}`, key: `bottom-${view.id}` }, screen.bottom) : null,
      view.tabs ? tabBar() : null)
    : null;
  // What floats at the top: a pushed screen's bar, a tab's small title, or only the fade under the status area.
  const bar = screen.bar || navBar();
  // What is in the bar changes with the screen: it arrives with it.
  if (entering) bar.classList.add('nav-in');
  // The content starts below the bar wherever the bar holds a title or a button from the outset.
  const empty = !bar.querySelector('.nav-back, .nav-action') && (bar.classList.contains('is-large') || bar.classList.contains('is-bare'));
  const under = empty ? '' : ' has-bar';
  root = morph(root, h('div', { class: 'app', id: 'app' },
    h('main', { class: `screen screen-${view.id}${under}${entering ? ` enter-${entering}` : ''}`, id: 'screen', key }, screen.body),
    bar,
    dock));
  noteDock();
  // The screen that was left moves off as the new one moves in.
  if (changed && entering && live && !live.isConnected && !reducedMotion()) ghosts.show(live, entering, scrolled);

  const active = app.doc.activeSession;
  const inWorkout = view.id === 'workout' && Boolean(active);
  if (changed) {
    shownKey = key;
    const remembered = entering === 'push' ? 0 : scrollMemo.get(key) || 0;
    if (remembered) document.getElementById('screen').scrollTop = remembered;
  }
  if (inWorkout) {
    if (changed) { if (active.open > 0) revealOpenCard(false); } else if (active.open !== shownOpen) revealOpenCard(true);
    shownOpen = active.open;
  } else {
    shownOpen = null;
  }
  noteScroll();

  wake.want(inWorkout);
  ticker.run(inWorkout);
}

/* ------------------------------------------------------------------ */
/* The clock: elapsed time and the rest timer, from timestamps         */
/* ------------------------------------------------------------------ */

const ticker = {
  id: 0,
  phase: 'none',

  run(on) {
    if (on) {
      this.phase = S.restView(app.doc.activeSession, app.now()).phase;
      if (!this.id) this.id = setInterval(() => this.tick(), 250);
    } else if (this.id) {
      clearInterval(this.id);
      this.id = 0;
    }
  },

  tick() {
    const active = app.doc.activeSession;
    if (!active) return;
    const now = app.now();
    const rest = S.restView(active, now);

    const ended = active.rest && now >= active.rest.endsAt ? active.rest.endsAt : null;
    if (ended != null && sound.playedFor !== ended) {
      sound.playedFor = ended;
      if (document.visibilityState === 'visible' && now - ended < 1500) sound.chime();
    }

    if (rest.phase !== this.phase) {
      // The "rest is over" cue has had its time: clear the stored timer.
      if (rest.phase === 'none' && active.rest) app.update((doc) => S.clearRest(doc));
      else render();
      return;
    }

    const elapsed = document.getElementById('elapsed');
    if (elapsed) {
      const text = fmtClock((now - Date.parse(active.startedAt)) / 1000);
      if (elapsed.textContent !== text) elapsed.textContent = text;
    }
    if (rest.phase === 'running') {
      const time = document.getElementById('rest-time');
      const fill = document.getElementById('rest-fill');
      const text = fmtClock(rest.remaining);
      if (time && time.textContent !== text) time.textContent = text;
      if (fill) fill.style.transform = `scaleX(${rest.fraction.toFixed(4)})`;
    }
  },
};

/* ------------------------------------------------------------------ */
/* Offline: the service worker and its updates                         */
/* ------------------------------------------------------------------ */

function watchServiceWorker() {
  if (!app.sw.supported) return;
  const container = navigator.serviceWorker;
  // The page reloads for an update only when the owner asked for it.
  container.addEventListener('controllerchange', () => { if (app.sw.reloading) window.location.reload(); });
  container.register('sw.js').then((reg) => {
    app.sw.reg = reg;
    const noteWaiting = () => {
      const waiting = Boolean(reg.waiting && container.controller);
      if (waiting !== app.sw.waiting) { app.sw.waiting = waiting; render(); }
    };
    const track = (worker) => { if (worker) worker.addEventListener('statechange', noteWaiting); };
    noteWaiting();
    track(reg.installing);
    reg.addEventListener('updatefound', () => track(reg.installing));
  }).catch(() => {
    app.sw.supported = false;
    render();
  });
  // "Ready" means the app's files really are saved on this phone, not just that a worker is running.
  container.ready
    .then(() => caches.keys())
    .then((names) => {
      app.sw.ready = names.some((name) => name.startsWith('workout-tracker-'));
      render();
    })
    .catch(() => {});
}

/**
 * The phone looks for a new version when the app is opened. An app left in the
 * background for days is never "opened", so look again when it comes back to
 * the front, at most once an hour. Finding one only shows "Update ready".
 */
let lookedForUpdateAt = Date.now();
function lookForUpdate() {
  const reg = app.sw.reg;
  if (!reg || Date.now() - lookedForUpdateAt < 60 * 60 * 1000) return;
  lookedForUpdateAt = Date.now();
  reg.update().catch(() => { /* offline: try again next time */ });
}

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

function listen() {
  // Tapping away from a number field closes the keypad; tapping away from a chart hides its tooltip.
  document.addEventListener('pointerdown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const field = document.activeElement;
    if (isField(field) && field !== target && !(target && target.closest('label'))) field.blur();
    if (!(target && target.closest('.chart'))) {
      for (const chart of document.querySelectorAll('.chart.has-tip')) chart.classList.remove('has-tip');
    }
  }, true);

  // Scrolling does not bubble, so it is caught on the way down. Only the screen itself is of interest.
  document.addEventListener('scroll', (event) => { if (event.target && event.target.id === 'screen') noteScroll(); }, { capture: true, passive: true });

  // No long-press menu on controls.
  document.addEventListener('contextmenu', (event) => { if (!isField(event.target)) event.preventDefault(); });

  // iOS can leave the page shifted after the keypad closes.
  document.addEventListener('focusout', () => setTimeout(() => {
    const el = document.activeElement;
    if (!isField(el) && !(el && el.tagName === 'SELECT')) window.scrollTo(0, 0);
  }, 80));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    sound.wake();
    render();
    lookForUpdate();
  });

  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });

  const standalone = window.matchMedia('(display-mode: standalone)');
  const noteStandalone = () => {
    app.standalone = standalone.matches || navigator.standalone === true;
    // Only iOS has navigator.standalone, and it is true only in an app on the Home Screen.
    app.homeScreen = navigator.standalone === true ? 'ios' : null;
  };
  noteStandalone();
  standalone.addEventListener('change', () => { noteStandalone(); render(); });
}

async function boot() {
  listen();
  // An address that names an icon is opened to add the app to the Home Screen with it. The page
  // names that picture to the phone at once, before the stored settings have been read.
  const linked = new URLSearchParams(window.location.search).get('icon');
  if (isIcon(linked)) document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', iconFile(linked));
  try {
    const loaded = await store.load();
    if (loaded.doc) app.doc = S.repairDoc(loaded.doc);
    app.storage.recovered = loaded.recovered;
    app.storage.damaged = loaded.damaged;
    // Put the recovered copy back as the current one straight away.
    if (loaded.recovered) persist();
  } catch {
    app.storage.ok = false;
    app.storage.error = 'This browser will not store data for the app, so nothing is kept after you close it.';
  }

  const active = app.doc.activeSession;
  if (active && app.doc.setupComplete && app.now() - Date.parse(active.startedAt) < REOPEN_WITHIN_MS) {
    app.ui.stack = [{ name: 'workout' }];
  }

  // An address that names an icon asks for that one on the Home Screen. In a
  // browser, that is what the page was opened for, so it starts on how to add it.
  const wanted = new URLSearchParams(window.location.search).get('icon');
  if (isIcon(wanted)) {
    if (app.doc.settings.appearance.icon !== wanted) {
      app.doc.settings.appearance.icon = wanted;
      persist();
    }
    if (!app.standalone) app.ui.install = true;
  }

  root = document.getElementById('app');
  render();
  refreshStorage(true);
  watchServiceWorker();
}

// For the browser tests, and handy in the console.
window.__app = app;

boot();
