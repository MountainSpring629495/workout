/** Layout pieces shared by the screens. */

import { h, icon } from '../ui.js';
import { OUTCOME_LABEL } from '../format.js';

/** Large title at the top of a tab. */
export function titleBar({ eyebrow, title, trailing }) {
  return h('header', { class: 'titlebar' },
    h('div', { class: 'titlebar-text' },
      eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
      h('h1', { class: 'title' }, title)),
    trailing || null);
}

/** Compact bar at the top of a pushed screen: back, title, one action. */
export function navBar({ title, sub, onBack, backLabel = 'Back', action }) {
  return h('header', { class: 'navbar' },
    h('div', { class: 'navbar-side' },
      onBack ? h('button', { class: 'nav-back', type: 'button', dataset: { action: 'back' }, onclick: onBack }, icon('left', 22), h('span', null, backLabel)) : null),
    h('div', { class: 'navbar-title' },
      h('span', { class: 'navbar-name' }, title),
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
    onClick ? h('span', { class: 'row-chevron' }, icon('right', 18)) : null,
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
    h('span', { class: 'banner-icon' }, icon(iconName, 22)),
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

export function tile(label, value, sub) {
  return h('div', { class: 'tile' },
    h('span', { class: 'tile-label' }, label),
    h('span', { class: 'tile-value' }, value),
    sub ? h('span', { class: 'tile-sub' }, sub) : null);
}

/** The app mark: a barbell seen from the front. */
export function appMark(size = 72) {
  return h('span', { class: 'mark', style: { width: `${size}px`, height: `${size}px` } }, icon('today', Math.round(size * 0.62)));
}
