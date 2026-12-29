/** Layout pieces shared by the screens. */

import { h, icon } from '../ui.js';
import { OUTCOME_LABEL } from '../format.js';
import { iconFile } from '../themes.js';

/** Large title at the top of a tab. */
export function titleBar({ eyebrow, title, trailing }) {
  return h('header', { class: 'titlebar' },
    h('div', { class: 'titlebar-text' },
      eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
      h('h1', { class: 'title' }, title)),
    trailing || null);
}

/**
 * The bar that floats over the top of a screen. The app shell places it; a
 * screen hands it over as its `bar`.
 *
 * A pushed screen has a Back button, its title and at most one action. A tab
 * (`large`) has its title in large type in the page itself, and the bar shows
 * it small only once the page has scrolled. With neither, the bar is just the
 * fade under the status area.
 */
export function navBar({ title, sub, onBack, backLabel = 'the last screen', action, large = false } = {}) {
  const kind = large ? ' is-large' : title ? '' : ' is-bare';
  return h('header', { class: `navbar${kind}`, id: 'topbar', key: 'topbar' },
    h('div', { class: 'navbar-side' },
      onBack ? h('button', { class: 'nav-back', type: 'button', 'aria-label': `Back to ${backLabel}`, dataset: { action: 'back' }, onclick: onBack }, icon('left', 24)) : null),
    h('div', { class: 'navbar-title', 'aria-hidden': large ? 'true' : null },
      title ? h('span', { class: 'navbar-name' }, title) : null,
      sub ? h('span', { class: 'navbar-sub' }, sub) : null),
    h('div', { class: 'navbar-side is-end' }, action || null));
}

export function section(title, ...children) {
  return h('section', { class: 'section' },
    title ? h('h2', { class: 'section-title' }, title) : null,
    children);
}

export function group(...rows) {
  return h('div', { class: 'group' }, rows);
}

/** The small arrow at the end of a row that opens something. */
export function chevron() {
  return h('span', { class: 'row-chevron' }, icon('right', 16));
}

/**
 * One row of a grouped list. With `onClick` it is a button and shows a chevron.
 */
export function row({ key, title, sub, value, trailing, onClick, tone, lead, action }) {
  const content = [
    lead ? h('span', { class: 'row-lead' }, lead) : null,
    h('span', { class: 'row-text' },
      h('span', { class: 'row-title' }, title),
      sub ? h('span', { class: 'row-sub' }, sub) : null),
    value != null ? h('span', { class: 'row-value' }, value) : null,
    trailing || null,
    onClick && tone !== 'danger' ? chevron() : null,
  ];
  const cls = `row${tone ? ` is-${tone}` : ''}`;
  if (onClick) return h('button', { class: `${cls} is-button`, type: 'button', key, dataset: { action }, onclick: onClick }, content);
  return h('div', { class: cls, key }, content);
}

export function note(...content) {
  return h('p', { class: 'note' }, content);
}

/** A notice card on Today or the summary. */
export function banner({ key, tone = 'info', iconName = 'info', title, text, action }) {
  return h('div', { class: `banner is-${tone}`, key },
    h('span', { class: 'banner-icon' }, icon(iconName, 24)),
    h('div', { class: 'banner-text' },
      h('p', { class: 'banner-title' }, title),
      text ? h('p', { class: 'banner-body' }, text) : null,
      action || null));
}

const OUTCOME_ICON = { progress: 'up', hold: 'flat', miss: 'drop', skipped: 'dash', top: 'star' };

/** Icon and label together, so the outcome never rests on colour alone. */
export function outcomeBadge(outcome) {
  return h('span', { class: `badge is-${outcome}` }, icon(OUTCOME_ICON[outcome] || 'dash', 14), OUTCOME_LABEL[outcome] || outcome);
}

/** A figure with its name over it. `unit` is set smaller, after the figure. */
export function tile(label, value, unit) {
  return h('div', { class: 'tile' },
    h('span', { class: 'tile-label' }, label),
    h('span', { class: 'tile-value' }, value, unit ? h('span', { class: 'tile-unit' }, ` ${unit}`) : null));
}

/**
 * One of the app's Home Screen icons, by its id, with the corners the Home
 * Screen gives it. The picture is 180 pixels square, which is 60 points on the
 * phone: shown at that size or smaller it is as sharp as on the Home Screen.
 */
export function appMark(id, size = 60) {
  return h('img', { class: 'mark', src: iconFile(id), width: size, height: size, alt: '', draggable: 'false' });
}

/** The app's own mark where no particular icon is meant: a dumbbell on a roundel of glass. */
export function emblem(size = 96) {
  return h('span', { class: 'emblem', style: { '--size': `${size}px` } }, icon('today', Math.round(size * 0.52)));
}

/**
 * How far a figure has moved: an arrow for the direction and the size of the
 * move beside it. The arrow says which way; the colour only agrees with it.
 */
export function delta(change, unit = '') {
  if (change == null) return null;
  if (change === 0) return h('span', { class: 'delta is-flat' }, 'No change');
  const up = change > 0;
  const size = Math.round(Math.abs(change) * 10) / 10;
  return h('span', { class: `delta is-${up ? 'up' : 'down'}` },
    icon(up ? 'up' : 'drop', 14),
    h('span', { class: 'sr-only' }, up ? 'Up ' : 'Down '),
    `${size}${unit ? ` ${unit}` : ''}`);
}
