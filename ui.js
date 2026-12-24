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
  let cursor = from.firstChild;
  for (const next of [...to.childNodes]) {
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
/* Icons: original line drawings on a 24 px grid                       */
/* ------------------------------------------------------------------ */

const ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
  close: ['M6 6l12 12M18 6L6 18'],
  right: ['M9 5l7 7-7 7'],
  left: ['M15 5l-7 7 7 7'],
  down: ['M5 9l7 7 7-7'],
  swap: ['M4 8h13l-3.5-3.5M20 16H7l3.5 3.5'],
  up: ['M12 19V5M6 11l6-6 6 6'],
  flat: ['M5 12h14M13 6l6 6-6 6'],
  drop: ['M12 5v14M6 13l6 6 6-6'],
  dash: ['M7 12h10'],
  today: ['M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11'],
  progress: ['M4 19V5M4 19h16M7.5 15l3.5-4 3 2.5 4.5-6'],
  program: ['M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01'],
  settings: ['M4 8h9M17 8h3M4 16h3M11 16h9', { circle: [15, 8, 2] }, { circle: [9, 16, 2] }],
  timer: [{ circle: [12, 13, 7] }, 'M12 13V9.5M9.5 3h5'],
  clock: [{ circle: [12, 12, 8] }, 'M12 8v4l2.5 2.5'],
  star: [{ fill: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z' }],
  bolt: [{ fill: 'M13 3L5 13.5h6L10 21l8.5-11H12.5z' }],
  export: ['M12 15V4M8 8l4-4 4 4M5 13v5a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18v-5'],
  import: ['M12 4v11M8 11l4 4 4-4M5 13v5a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18v-5'],
  info: [{ circle: [12, 12, 8.5] }, 'M12 11v5M12 7.8h.01'],
  alert: ['M12 4.5l8.5 14.5h-17zM12 10v4M12 16.6h.01'],
  table: ['M4 6h16v12H4zM4 10h16M4 14h16M10 6v12'],
  chart: ['M4 19V5M4 19h16M8 15l3.5-4 3 2.5L19 8'],
  play: [{ fill: 'M8 5.5v13l11-6.5z' }],
};

export function icon(name, size = 24) {
  const parts = (ICONS[name] || []).map((part) => {
    if (typeof part === 'string') return s('path', { d: part });
    if (part.circle) return s('circle', { cx: part.circle[0], cy: part.circle[1], r: part.circle[2] });
    return s('path', { d: part.fill, class: 'icon-fill' });
  });
  return s('svg', { class: `icon icon-${name}`, width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, parts);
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
  const backdrop = h('div', { class: 'sheet-backdrop' },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
      h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
      content));
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop && dismissible) close(undefined); });
  overlayRoot().append(backdrop);
  // Two frames, so the first paint is the closed state and the transition runs.
  requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('is-open')));
  return { close, refresh, closed };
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

export function segmented({ options, value, label, onChange }) {
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label },
    options.map((option) => h('button', {
      class: `segment${option.value === value ? ' is-on' : ''}`, type: 'button',
      'aria-pressed': String(option.value === value),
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
