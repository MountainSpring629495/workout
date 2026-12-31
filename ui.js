/**
 * Small DOM toolkit: element builders, an in-place tree update, icons,
 * sheets, toasts and the shared controls.
 *
 * Screens are rebuilt as a fresh tree on every change and `morph` applies the
 * difference to the live DOM, so focus, scroll position and pressed states
 * survive a re-render. One rule follows from that: an event handler must not
 * keep a reference to an element built in the same pass. It reads
 * `event.currentTarget` or looks the element up when it runs.
 *
 * No inline style attributes are written (the Content Security Policy forbids
 * them); styles are set through the CSSOM.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function listen(el, type, fn) {
  const bag = el.__on || (el.__on = {});
  if (!(type in bag)) el.addEventListener(type, (event) => { const run = el.__on[type]; if (run) run(event); });
  bag[type] = fn;
}

function setProps(el, props) {
  for (const key in props) {
    const value = props[key];
    if (value == null || value === false) continue;
    if (key === 'key') el.dataset.key = value;
    else if (key === 'class') el.setAttribute('class', value);
    else if (key === 'style') {
      for (const name in value) {
        if (name.startsWith('--')) el.style.setProperty(name, value[name]); else el.style[name] = value[name];
      }
    } else if (key === 'dataset') {
      for (const name in value) if (value[name] != null) el.dataset[name] = value[name];
    } else if (key.startsWith('on') && typeof value === 'function') listen(el, key.slice(2), value);
    else if (key === 'value') { el.setAttribute('value', value); el.value = value; }
    else if (key === 'checked') { el.setAttribute('checked', ''); el.checked = true; }
    else el.setAttribute(key, value === true ? '' : String(value));
  }
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false || child === '') continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Build an HTML element. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) setProps(el, props);
  append(el, children);
  if (tag === 'select' && props && props.value != null) el.value = props.value;
  return el;
}

/** Build an SVG element. */
export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  if (props) setProps(el, props);
  append(el, children);
  return el;
}

function morphChildren(from, to) {
  const keyed = new Map();
  for (const child of from.children) {
    if (child.dataset.key != null) keyed.set(child.dataset.key, child);
  }
  const wanted = new Set();
  for (const child of to.children) {
    if (child.dataset.key != null) wanted.add(child.dataset.key);
  }
  let cursor = from.firstChild;
  for (const next of [...to.childNodes]) {
    // A keyed child the new tree has no place for is taken out as soon as it is met. Left in until the
    // end, everything after it would have to be moved round it, and a thing that is taken off the page
    // and put back starts afresh: what was sliding in it (the glass under the tabs) would jump instead.
    while (cursor && cursor.nodeType === 1 && cursor.dataset.key != null && !wanted.has(cursor.dataset.key)) {
      const gone = cursor;
      cursor = cursor.nextSibling;
      keyed.delete(gone.dataset.key);
      gone.remove();
    }
    const key = next.nodeType === 1 ? next.dataset.key : undefined;
    let match = null;
    if (key != null) match = keyed.get(key) || null;
    else if (cursor && cursor.nodeType === next.nodeType && cursor.nodeName === next.nodeName && (cursor.nodeType !== 1 || cursor.dataset.key == null)) match = cursor;
    if (match) {
      if (match === cursor) cursor = cursor.nextSibling;
      else from.insertBefore(match, cursor);
      morph(match, next);
    } else {
      from.insertBefore(next, cursor);
    }
  }
  while (cursor) {
    const after = cursor.nextSibling;
    cursor.remove();
    cursor = after;
  }
}

/** Make the live node `from` match the freshly built node `to`. Returns the live node. */
export function morph(from, to) {
  if (from === to) return from;
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) { from.replaceWith(to); return to; }
  if (from.nodeType !== 1) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return from;
  }
  if (from.dataset.key !== to.dataset.key) { from.replaceWith(to); return to; }

  for (const { name } of [...from.attributes]) {
    if (name !== 'style' && !to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (name !== 'style' && from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  if (from.style.cssText !== to.style.cssText) from.style.cssText = to.style.cssText;

  const handlers = to.__on || {};
  if (from.__on) for (const type in from.__on) if (!(type in handlers)) from.__on[type] = null;
  for (const type in handlers) listen(from, type, handlers[type]);

  morphChildren(from, to);

  const tag = from.nodeName;
  if (tag === 'INPUT' && (from.type === 'checkbox' || from.type === 'radio')) from.checked = to.checked;
  else if ((tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') && document.activeElement !== from && from.value !== to.value) from.value = to.value;
  return from;
}

/* ------------------------------------------------------------------ */
/* Icons: one family of original drawings on a 24 px grid              */
/* ------------------------------------------------------------------ */

/*
 * Two kinds, as on the phone itself. What you tap to do something is a line
 * drawing: one weight of line, round ends, round corners. What names a place
 * (the four tabs) or marks a result (a record, a streak) is a solid shape.
 *
 * A part is a line path (a string), or one of:
 *   { ring: [cx, cy, r] }        a circle, as a line
 *   { frame: [x, y, w, h, r] }   a rounded rectangle, as a line
 *   { dot: [cx, cy, r] }         a filled circle
 *   { bar: [x, y, w, h, r] }     a filled rounded rectangle
 *   { solid: d }                 a filled shape with softened corners
 *   { cut: d }                   a filled shape with holes cut through it
 */
const row = (y) => `M6.4 ${y}a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM11.4 ${y - 1}h5.2a1 1 0 0 1 0 2h-5.2a1 1 0 0 1 0-2z`;

const ICONS = {
  check: ['M5 12.75l4.25 4.25L19 7.25'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
  close: ['M6.5 6.5l11 11M17.5 6.5l-11 11'],
  right: ['M9.5 5.5L16 12l-6.5 6.5'],
  left: ['M14.5 5.5L8 12l6.5 6.5'],
  down: ['M5.5 9.25L12 15.75l6.5-6.5'],
  swap: ['M7.5 4.5L4 8l3.5 3.5M4 8h16M16.5 12.5L20 16l-3.5 3.5M20 16H4'],
  up: ['M12 19V5M6 11l6-6 6 6'],
  flat: ['M5 12h14M13 6l6 6-6 6'],
  drop: ['M12 5v14M6 13l6 6 6-6'],
  dash: ['M7 12h10'],
  export: ['M12 14.5V3.5M7.5 8L12 3.5 16.5 8', 'M4.5 15.5V18a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-2.5'],
  import: ['M12 3.5v11M7.5 10L12 14.5 16.5 10', 'M4.5 15.5V18a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-2.5'],
  info: [{ ring: [12, 12, 9] }, 'M12 11.25v5.25', { dot: [12, 7.85, 1.15] }],
  alert: ['M10.27 4.5a2 2 0 0 1 3.46 0l7 12.25a2 2 0 0 1-1.73 3H5a2 2 0 0 1-1.73-3z', 'M12 9.5v4', { dot: [12, 16.6, 1.15] }],
  table: [{ frame: [3.5, 4.5, 17, 15, 3.5] }, 'M3.5 9.75h17M3.5 14.5h17M9.75 4.5v15'],
  chart: ['M4 4.5V17a2.5 2.5 0 0 0 2.5 2.5H20', 'M8 14.5l3.5-4 3 2.5L19 7.5'],
  // Three colours overlapping.
  swatch: [{ ring: [8.5, 9, 5] }, { ring: [15.5, 9, 5] }, { ring: [12, 15, 5] }],
  // An icon on a Home Screen, with a small barbell on it.
  appicon: [{ frame: [3.5, 3.5, 17, 17, 5] }, 'M8 12h8M9.75 9.5v5M14.25 9.5v5'],
  copy: [{ frame: [8.5, 8.5, 12, 12, 3] }, 'M15.5 5v-.25a1.75 1.75 0 0 0-1.75-1.75h-8.5A1.75 1.75 0 0 0 3.5 4.75v8.5A1.75 1.75 0 0 0 5.25 15H5.5'],
  calendar: [{ frame: [3.5, 5, 17, 15.5, 3.5] }, 'M3.5 10h17M8 3v3.5M16 3v3.5'],
  clock: [{ ring: [12, 12, 8.75] }, 'M12 7.5V12l3 2'],
  // A dumbbell seen from the side: the bar, and two plates at each end.
  today: [{ bar: [2, 10.85, 20, 2.3, 1.15] }, { bar: [2.9, 7.6, 2.7, 8.8, 1.35] }, { bar: [6.3, 4.4, 4, 15.2, 1.8] }, { bar: [13.7, 4.4, 4, 15.2, 1.8] }, { bar: [18.4, 7.6, 2.7, 8.8, 1.35] }],
  // Three bars, each taller than the last.
  progress: [{ bar: [3.5, 12.5, 4.5, 8.5, 1.6] }, { bar: [9.75, 8, 4.5, 13, 1.6] }, { bar: [16, 3, 4.5, 18, 1.6] }],
  // The plan: a card with its list cut through it.
  program: [{ cut: `M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z${row(8)}${row(12)}${row(16)}` }],
  // A gear with eight teeth.
  settings: [{ cut: 'M10.3 4.9l.27-2.49a9.7 9.7 0 0 1 2.86 0l.27 2.49a7.3 7.3 0 0 1 2.11.88l1.96-1.58a9.7 9.7 0 0 1 2.03 2.03l-1.58 1.96a7.3 7.3 0 0 1 .88 2.11l2.49.27a9.7 9.7 0 0 1 0 2.86l-2.49.27a7.3 7.3 0 0 1-.88 2.11l1.58 1.96a9.7 9.7 0 0 1-2.03 2.03l-1.96-1.58a7.3 7.3 0 0 1-2.11.88l-.27 2.49a9.7 9.7 0 0 1-2.86 0l-.27-2.49a7.3 7.3 0 0 1-2.11-.88L6.23 19.8a9.7 9.7 0 0 1-2.03-2.03l1.58-1.96a7.3 7.3 0 0 1-.88-2.11l-2.49-.27a9.7 9.7 0 0 1 0-2.86l2.49-.27a7.3 7.3 0 0 1 .88-2.11L4.2 6.23A9.7 9.7 0 0 1 6.23 4.2l1.96 1.58a7.3 7.3 0 0 1 2.11-.88zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z', soft: true }],
  // A padlock: what is here stays here.
  lock: ['M8 10.5V8a4 4 0 0 1 8 0v2.5', { bar: [5, 10.25, 14, 10.75, 3] }],
  // A magnifying glass.
  search: [{ ring: [10.75, 10.75, 6.25] }, 'M15.4 15.4L20 20'],
  // A book of exercises: two pages and a spine.
  library: [{ frame: [3.5, 4.5, 17, 15, 3.5] }, 'M12 4.5v15M7 9h1.75M7 12.5h1.75M15.25 9H17M15.25 12.5H17'],
  edit: ['M4.5 19.5l1.1-4.4L16.3 4.4a1.9 1.9 0 0 1 2.7 0l.6.6a1.9 1.9 0 0 1 0 2.7L8.9 18.4z', 'M14.5 6.2l3.3 3.3'],
  trash: ['M5 7h14M10 4.5h4M7 7l.7 11.1a1.5 1.5 0 0 0 1.5 1.4h5.6a1.5 1.5 0 0 0 1.5-1.4L17 7M10.25 11v5M13.75 11v5'],
  star: [{ solid: 'M12 3.4l2.65 5.45 6 .85-4.35 4.2 1.05 5.95L12 17.05 6.65 19.85l1.05-5.95-4.35-4.2 6-.85z' }],
  bolt: [{ solid: 'M13.4 3L5.4 13.25h5.35L9.6 21l8-10.25h-5.35z' }],
};

function drawn(part) {
  if (typeof part === 'string') return s('path', { d: part });
  if (part.ring) return s('circle', { cx: part.ring[0], cy: part.ring[1], r: part.ring[2] });
  if (part.frame) return s('rect', { x: part.frame[0], y: part.frame[1], width: part.frame[2], height: part.frame[3], rx: part.frame[4] });
  if (part.dot) return s('circle', { cx: part.dot[0], cy: part.dot[1], r: part.dot[2], class: 'icon-fill' });
  if (part.bar) return s('rect', { x: part.bar[0], y: part.bar[1], width: part.bar[2], height: part.bar[3], rx: part.bar[4], class: 'icon-fill' });
  if (part.solid) return s('path', { d: part.solid, class: 'icon-solid' });
  return s('path', { d: part.cut, class: part.soft ? 'icon-solid' : 'icon-fill', 'fill-rule': 'evenodd' });
}

export function icon(name, size = 24) {
  return s('svg', { class: `icon icon-${name}`, width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, (ICONS[name] || []).map(drawn));
}

/* ------------------------------------------------------------------ */
/* Sheets, confirmations and toasts. Built in the page, never alert(). */
/* ------------------------------------------------------------------ */

const overlayRoot = () => document.getElementById('overlays');

/**
 * Slide a sheet up from the bottom. `build(close, refresh)` returns its
 * content and is called again by `refresh()`. Resolves `closed` with the value
 * given to `close`.
 */
export function openSheet(build, { dismissible = true, label = 'Dialog' } = {}) {
  let settle;
  const closed = new Promise((resolve) => { settle = resolve; });
  let gone = false;
  const close = (result) => {
    if (gone) return;
    gone = true;
    backdrop.classList.remove('is-open');
    setTimeout(() => backdrop.remove(), 320);
    settle(result);
  };
  const refresh = () => { if (!gone) content = morph(content, h('div', { class: 'sheet-body' }, build(close, refresh))); };
  let content = h('div', { class: 'sheet-body' }, build(close, refresh));
  const handle = h('div', { class: 'sheet-handle', 'aria-hidden': 'true' }, h('div', { class: 'sheet-grip' }));
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, handle, content);
  const backdrop = h('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop && dismissible) close(undefined); });
  if (dismissible) pullToClose(handle, sheet, () => close(undefined));
  overlayRoot().append(backdrop);
  // Two frames, so the first paint is the closed state and the transition runs.
  requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('is-open')));
  return { close, refresh, closed };
}

/**
 * Let a sheet be pulled down by its handle. It follows the finger; let go far
 * enough down, or with a flick, and it closes. Otherwise it springs back.
 */
function pullToClose(handle, sheet, close) {
  let pull = null;
  const end = (event) => {
    if (!pull) return;
    const { dy } = pull;
    // A flick is a finger still moving as it lifts. One that moved and then rested has no speed left.
    const speed = event.timeStamp - pull.at > 90 ? 0 : pull.speed;
    pull = null;
    try { handle.releasePointerCapture(event.pointerId); } catch { /* it was never held */ }
    // The sheet's own transition takes it from where the finger left it: down and away, or back up.
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dy > Math.min(180, sheet.offsetHeight * 0.3) || speed > 0.55) close();
  };
  handle.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    pull = { from: event.clientY, dy: 0, speed: 0, at: event.timeStamp, y: event.clientY };
    try { handle.setPointerCapture(event.pointerId); } catch { /* not a pointer that can be held */ }
  });
  handle.addEventListener('pointermove', (event) => {
    if (!pull) return;
    const dy = Math.max(0, event.clientY - pull.from);
    const dt = event.timeStamp - pull.at;
    if (dt > 0) pull.speed = (event.clientY - pull.y) / dt;
    pull.at = event.timeStamp;
    pull.y = event.clientY;
    pull.dy = dy;
    sheet.style.transition = 'none';
    sheet.style.transform = `translateY(${dy}px)`;
  });
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', (event) => { if (pull) { pull.dy = 0; pull.speed = 0; } end(event); });
}

export function closeAllSheets() {
  for (const el of [...overlayRoot().children]) el.remove();
}

/** Ask a yes or no question. Resolves true when confirmed. */
export function confirmSheet({ title, message, confirm = 'OK', cancel = 'Cancel', destructive = false }) {
  return openSheet((close) => [
    h('h2', { class: 'sheet-title' }, title),
    message ? h('p', { class: 'sheet-text' }, message) : null,
    h('div', { class: 'sheet-actions' },
      h('button', { class: `btn ${destructive ? 'btn-danger' : 'btn-primary'}`, type: 'button', dataset: { action: 'confirm' }, onclick: () => close(true) }, confirm),
      cancel ? h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close(false) }, cancel) : null),
  ], { label: title }).closed.then(Boolean);
}

/** Tell the owner something, with one button. */
export function noticeSheet({ title, message, button = 'OK' }) {
  return confirmSheet({ title, message, confirm: button, cancel: null });
}

/** A confirmation that only unlocks once `word` has been typed. */
export function typedConfirmSheet({ title, message, word, confirm }) {
  let typed = '';
  return openSheet((close, refresh) => [
    h('h2', { class: 'sheet-title' }, title),
    h('p', { class: 'sheet-text' }, message),
    h('input', {
      class: 'field', type: 'text', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
      enterkeyhint: 'done', placeholder: `Type ${word}`, 'aria-label': `Type ${word} to confirm`, value: typed,
      oninput: (event) => { typed = event.currentTarget.value; refresh(); },
      onkeydown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
    }),
    h('div', { class: 'sheet-actions' },
      h('button', {
        class: 'btn btn-danger', type: 'button', dataset: { action: 'confirm' },
        disabled: typed.trim().toUpperCase() !== word,
        onclick: () => close(true),
      }, confirm),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(false) }, 'Cancel')),
  ], { label: title }).closed.then(Boolean);
}

export function toast(message) {
  const root = document.getElementById('toasts');
  const el = h('div', { class: 'toast', role: 'status' }, message);
  root.replaceChildren(el);
  setTimeout(() => el.classList.add('is-leaving'), 2200);
  setTimeout(() => el.remove(), 2600);
}

/* ------------------------------------------------------------------ */
/* Motion that follows a change                                        */
/* ------------------------------------------------------------------ */

const SPRING = 'cubic-bezier(0.32, 0.72, 0, 1)';

export const lessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Make a change, and let what it moves slide to its new place instead of
 * jumping there. `selector` picks the things to watch; each is known by its
 * key, which must be its own among them. One that is new to the page fades
 * in. One that is much taller or shorter than it was opens out or closes up.
 * Returns what `change` returns.
 */
export function flip(selector, change) {
  if (lessMotion()) return change();
  const before = new Map();
  for (const el of document.querySelectorAll(selector)) {
    if (el.dataset.key != null) before.set(el.dataset.key, el.getBoundingClientRect());
  }
  const result = change();
  for (const el of document.querySelectorAll(selector)) {
    const was = before.get(el.dataset.key);
    if (typeof el.animate !== 'function') break;
    if (!was) {
      el.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: SPRING });
      continue;
    }
    const now = el.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    const grown = now.height - was.height;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(grown) < 12) continue;
    const from = { transform: `translate(${dx}px, ${dy}px)` };
    const to = { transform: 'none' };
    if (grown > 12) {
      // It opens downward from the height it had.
      from.clipPath = `inset(0 0 ${grown}px 0 round 26px)`;
      to.clipPath = 'inset(0 0 0 0 round 26px)';
    }
    el.animate([from, to], { duration: 460, easing: SPRING });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

/** Parse a typed number. Accepts a comma as the decimal mark. Returns null when it is not a number. */
export function parseNumber(text) {
  const value = Number.parseFloat(String(text).replace(',', '.').trim());
  return Number.isFinite(value) ? value : null;
}

/** Fields whose focusing tap the browser is still dealing with. */
const settling = new WeakSet();
/** Fields that have focus and have not been edited since they took it: what is typed next replaces the value. */
const untouched = new WeakSet();

function selectAll(el) {
  try { el.setSelectionRange(0, el.value.length); } catch { el.select(); }
}

const wholeSelected = (el) => el.selectionStart === 0 && el.selectionEnd === el.value.length;

const leaveAlone = (el) => { settling.delete(el); untouched.delete(el); };

// The tap that gives a field focus also places the caret. Chromium does that before the tap's
// click; WebKit, the engine on the phone, does it a moment after, which undoes the selection.
// So while that tap is being dealt with, a selection that shrinks is put back.
if (typeof document !== 'undefined') {
  document.addEventListener('selectionchange', () => {
    const el = document.activeElement;
    if (el && settling.has(el) && !wholeSelected(el)) selectAll(el);
  });
}

/** The text of each field when its value was last passed on, so that a value is passed on once. */
const lastRead = new WeakMap();

/**
 * The handlers every typed number shares. Tapping the field selects its whole
 * value, so the next digits replace it instead of joining it. The selection is
 * only what the owner sees: whatever the browser has done with it by the time
 * the first digit arrives, that digit replaces the value. A second tap on the
 * field places the caret, and from then on it edits as usual.
 */
function typedNumber(onValue, onBlur) {
  // The browser's own "change" is not sent when the script was the last to set the text, as it
  // is below when the first digit replaces the value. So the field is also read when it loses focus.
  const read = (el) => {
    if (lastRead.get(el) === el.value) return;
    lastRead.set(el, el.value);
    const value = parseNumber(el.value);
    if (value != null) onValue(value);
  };
  return {
    onfocus: (event) => {
      const el = event.currentTarget;
      lastRead.set(el, el.value);
      untouched.add(el);
      settling.add(el);
      selectAll(el);
      setTimeout(() => settling.delete(el), 400);
    },
    onclick: (event) => { const el = event.currentTarget; if (settling.has(el)) selectAll(el); },
    onpointerdown: (event) => { const el = event.currentTarget; if (document.activeElement === el) leaveAlone(el); },
    oninput: (event) => {
      const el = event.currentTarget;
      const first = untouched.has(el);
      leaveAlone(el);
      // Changing the value or the selection just before the digit goes in does not work on
      // WebKit, so the digit is let in and the field is then left holding only what was typed.
      const typed = event.data;
      if (first && typeof typed === 'string' && typed !== '' && String(event.inputType).startsWith('insert') && el.value !== typed) {
        el.value = typed;
        try { el.setSelectionRange(typed.length, typed.length); } catch { /* the caret stays where the browser put it */ }
      }
    },
    onchange: (event) => read(event.currentTarget),
    onkeydown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
    onblur: (event) => { const el = event.currentTarget; leaveAlone(el); read(el); if (onBlur) onBlur(event); },
  };
}

/**
 * Minus, an editable value, plus. `onStep(-1 | 1)` and `onType(number)` report
 * changes; the caller re-renders with the new value.
 */
export function stepper({ key, text, label, decimal = false, canDec = true, canInc = true, onStep, onType, onBlur }) {
  return h('div', { class: 'stepper', key },
    h('button', { class: 'stepper-btn', type: 'button', 'aria-label': `Less ${label}`, disabled: !canDec, onclick: () => onStep(-1) }, icon('minus', 20)),
    h('input', {
      class: 'stepper-value', type: 'text', inputmode: decimal ? 'decimal' : 'numeric', enterkeyhint: 'done',
      autocomplete: 'off', 'aria-label': label, value: text,
      ...typedNumber(onType, onBlur),
    }),
    h('button', { class: 'stepper-btn', type: 'button', 'aria-label': `More ${label}`, disabled: !canInc, onclick: () => onStep(1) }, icon('plus', 20)));
}

/** Minus, a fixed label, plus. For counts that are never typed. */
export function counter({ key, text, label, canDec = true, canInc = true, onStep }) {
  return h('div', { class: 'stepper stepper-compact', key },
    h('button', { class: 'stepper-btn', type: 'button', 'aria-label': `Fewer ${label}`, disabled: !canDec, onclick: () => onStep(-1) }, icon('minus', 20)),
    h('span', { class: 'stepper-text', 'aria-live': 'polite' }, text),
    h('button', { class: 'stepper-btn', type: 'button', 'aria-label': `More ${label}`, disabled: !canInc, onclick: () => onStep(1) }, icon('plus', 20)));
}

export function toggle({ checked, label, onChange }) {
  return h('label', { class: 'switch' },
    h('input', { type: 'checkbox', checked, 'aria-label': label, onchange: (event) => onChange(event.currentTarget.checked) }),
    h('span', { class: 'switch-track', 'aria-hidden': 'true' }));
}

/** A row of choices of which one is on. `name` lets a test, or a style, find the control and its choices. */
export function segmented({ options, value, label, onChange, name }) {
  // Which choice is on is marked by a knob behind it, which slides to the next one: --at is where it sits, of --n places.
  const at = Math.max(0, options.findIndex((option) => option.value === value));
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label, dataset: { seg: name }, style: { '--n': String(options.length), '--at': String(at) } },
    h('span', { class: 'seg-thumb', 'aria-hidden': 'true' }),
    options.map((option) => h('button', {
      class: `segment${option.value === value ? ' is-on' : ''}`, type: 'button',
      'aria-pressed': String(option.value === value),
      dataset: { value: option.value },
      onclick: () => onChange(option.value),
    }, option.label)));
}

/** A typed number with a unit, for a settings row. */
export function numberField({ value, unit, label, onChange, onBlur }) {
  return h('span', { class: 'numfield' },
    h('input', {
      class: 'numfield-input', type: 'text', inputmode: 'decimal', enterkeyhint: 'done', autocomplete: 'off',
      'aria-label': label, value: String(value),
      ...typedNumber(onChange, onBlur),
    }),
    unit ? h('span', { class: 'numfield-unit' }, unit) : null);
}
