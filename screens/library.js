/**
 * The exercise library: every exercise the app knows, as tiles to look
 * through, search, and narrow to one muscle group.
 *
 * It is used two ways. On its own, a tile opens the exercise: how it moves,
 * how it is done, and why it is here. From the program builder, a tile adds
 * the exercise to the day that is being put together (and takes it out again
 * on a second tap), the way a song is added to a playlist; a tray at the foot
 * of the screen says what the day now holds.
 */

import { h, icon, openSheet, toast } from '../ui.js';
import * as S from '../session.js';
import { EXERCISES, GROUPS, LOAD_LABEL } from '../program.js';
import { SOURCES } from '../exercises.js';
import { PROGRAM_LIMITS } from '../model.js';
import { fmtClock } from '../format.js';
import { navBar } from './parts.js';
import { formThumb, formWell } from './formview.js';

const ALL = Object.values(EXERCISES);
const SHORT = { 'Hamstrings and glutes': 'Glutes and Hamstrings' };
const groupLabel = (name) => SHORT[name] || name;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What a search is matched against: the name, the muscle group and what it is loaded with. */
const haystack = (ex) => `${ex.name} ${ex.group} ${LOAD_LABEL[ex.load]}`.toLowerCase();

/** The exercises a search and a muscle group leave, in the order of the library. */
export function findExercises(query, groupName) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return ALL.filter((ex) => (!groupName || ex.group === groupName) && words.every((word) => haystack(ex).includes(word)));
}

/** Open the library afresh: nothing typed, every muscle group. `pick`: to add exercises to the day being built. */
export function openLibrary(app, { pick = false } = {}) {
  app.ui.library = { query: '', group: null };
  app.go(pick ? { name: 'library', pick: true } : { name: 'library' });
}

/** Add an exercise to the day being built, or take it out if it is there. */
function toggle(app, id) {
  const doc = app.doc;
  const draft = doc.draft;
  if (!draft) return;
  const dayIndex = draft.day;
  if (S.draftHas(doc, dayIndex, id)) {
    app.update((d) => { S.draftRemoveSlot(d, dayIndex, id); });
    return;
  }
  if (!S.isAvailable(doc, id)) { toast('List your dumbbells in Settings to use it'); return; }
  if (draft.days[dayIndex].slots.length >= PROGRAM_LIMITS.slots) { toast(`A day holds ${PROGRAM_LIMITS.slots} exercises at most`); return; }
  app.update((d) => { S.draftAddSlot(d, dayIndex, id); });
}

/** One exercise in full: how it moves, how it is done, and why it is in the library. */
export function exerciseDetails(app, id, { picking = false } = {}) {
  const ex = EXERCISES[id];
  if (!ex) return;
  openSheet((close) => {
    const doc = app.doc;
    const [sets, lo, hi, rest] = ex.plan;
    const draft = picking ? doc.draft : null;
    const added = Boolean(draft) && S.draftHas(doc, draft.day, id);
    return [
      h('p', { class: 'sheet-kicker' }, `${ex.group} \u00b7 ${LOAD_LABEL[ex.load]}`),
      h('h2', { class: 'sheet-title' }, ex.name),
      h('p', { class: 'sheet-meta' }, `Usually ${sets} \u00d7 ${lo}\u2013${hi}${ex.perSide ? ' per side' : ''} \u00b7 Rest ${fmtClock(rest)}`),
      formWell(ex),
      h('ul', { class: 'cues-list' }, ex.cues.map((cue) => h('li', null, cue))),
      h('div', { class: 'why' },
        h('p', { class: 'why-label' }, 'Why It Is Here'),
        h('p', { class: 'why-text' }, ex.why),
        ex.src.length ? h('ul', { class: 'why-sources' }, ex.src.map((key) => h('li', null, SOURCES[key]))) : null),
      h('div', { class: 'sheet-actions' },
        draft
          ? h('button', {
            class: `btn ${added ? 'btn-fill' : 'btn-primary'}`, type: 'button', dataset: { action: 'confirm' },
            onclick: () => { close(); toggle(app, id); },
          }, added ? 'Take Out of the Day' : 'Add to the Day')
          : null,
        h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close() }, 'Close')),
    ];
  }, { label: 'About this exercise' });
}

function tile(app, ex, picking) {
  const doc = app.doc;
  const available = S.isAvailable(doc, ex.id);
  const added = picking && S.draftHas(doc, doc.draft.day, ex.id);
  const open = () => exerciseDetails(app, ex.id, { picking });
  return h('div', {
    class: `tile-card${added ? ' is-added' : ''}${available ? '' : ' is-off'}`, key: `tile-${ex.id}`, dataset: { exercise: ex.id },
  },
  h('button', {
    class: 'tile-main', type: 'button', 'aria-pressed': picking ? String(added) : null,
    'aria-label': picking ? `${added ? 'Take out' : 'Add'} ${ex.name}` : `${ex.name}, ${LOAD_LABEL[ex.load]}`,
    dataset: { action: picking ? 'toggle-exercise' : 'open-exercise' },
    onclick: picking ? () => toggle(app, ex.id) : open,
  },
  h('span', { class: 'tile-figure' }, formThumb(ex.id)),
  h('span', { class: 'tile-name' }, ex.name),
  h('span', { class: 'tile-meta' }, available ? LOAD_LABEL[ex.load] : 'Needs dumbbells')),
  // Whether it is in the day: a plus that turns into a tick. The button under it does the work.
  picking ? h('span', { class: 'tile-mark', key: added ? 'mark-on' : 'mark-off', 'aria-hidden': 'true' }, icon(added ? 'check' : 'plus', 18)) : null,
  picking
    ? h('button', { class: 'tile-info', type: 'button', 'aria-label': `About the ${ex.name}`, dataset: { action: 'about-exercise' }, onclick: open }, icon('info', 22))
    : null);
}

export function libraryScreen(app, route) {
  const doc = app.doc;
  const draft = doc.draft;
  const picking = Boolean(route.pick && draft);
  const view = app.ui.library;
  const groupName = GROUPS.includes(view.group) ? view.group : null;
  const shown = findExercises(view.query, groupName);
  const filtered = Boolean(view.query.trim()) || Boolean(groupName);

  const search = h('label', { class: 'search', key: 'search' },
    icon('search', 20),
    h('input', {
      class: 'search-input', type: 'text', inputmode: 'search', placeholder: 'Search exercises', 'aria-label': 'Search exercises',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', value: view.query,
      oninput: (event) => { const value = event.currentTarget.value; app.view((ui) => { ui.library.query = value; }); },
      onkeydown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
    }),
    view.query
      ? h('button', {
        class: 'search-clear', type: 'button', 'aria-label': 'Clear the search',
        onclick: (event) => {
          // The field keeps what was typed while it has the keyboard, so it is emptied by hand.
          const field = event.currentTarget.closest('.search').querySelector('input');
          if (field) field.value = '';
          app.view((ui) => { ui.library.query = ''; });
        },
      }, icon('close', 16))
      : null);

  const filters = h('div', { class: 'filters', key: 'filters', role: 'group', 'aria-label': 'Muscle group' },
    [null, ...GROUPS].map((name) => h('button', {
      class: `chip${groupName === name ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(groupName === name),
      dataset: { group: name || 'all' }, onclick: () => app.view((ui) => { ui.library.group = name; }),
    }, name ? groupLabel(name) : 'All')));

  // With nothing narrowing it, the library is laid out by muscle group, each under its name.
  const grid = (list) => h('div', { class: 'tile-grid' }, list.map((ex) => tile(app, ex, picking)));
  let results;
  if (!shown.length) {
    results = h('p', { class: 'empty-note is-card', key: 'none' }, view.query.trim()
      ? `No exercise matches \u201c${view.query.trim()}\u201d${groupName ? ` in ${groupLabel(groupName)}` : ''}.`
      : 'No exercises here.');
  } else if (groupName) {
    results = h('div', { class: 'library-results', key: `only-${groupName}` }, grid(shown));
  } else {
    results = h('div', { class: 'library-results', key: 'by-group' }, GROUPS.map((name) => {
      const list = shown.filter((ex) => ex.group === name);
      return list.length
        ? h('section', { class: 'library-group', key: `group-${name}`, dataset: { group: name } }, h('h2', { class: 'section-title' }, groupLabel(name)), grid(list))
        : null;
    }));
  }

  let bottom = null;
  if (picking) {
    const dayIndex = Math.max(0, Math.min(draft.days.length - 1, draft.day));
    const day = draft.days[dayIndex];
    const names = day.slots.map((slot) => EXERCISES[slot.exercise].name);
    bottom = h('div', { class: 'tray' },
      h('div', { class: 'tray-text' },
        h('span', { class: 'tray-title' }, `${S.draftDayNames(draft)[dayIndex]} \u00b7 `, h('span', { class: 'tray-count', key: `count-${names.length}` }, plural(names.length, 'exercise'))),
        h('span', { class: 'tray-sub' }, names.length ? names.join(', ') : 'Tap an exercise to add it')),
      h('button', { class: 'btn btn-primary btn-small', type: 'button', dataset: { action: 'library-done' }, onclick: () => app.back() }, 'Done'));
  }

  const dayName = picking ? S.draftDayNames(draft)[Math.max(0, Math.min(draft.days.length - 1, draft.day))] : null;
  return {
    key: picking ? 'library-pick' : 'library',
    bar: navBar({ title: picking ? `Add to ${dayName}` : 'Exercise Library', onBack: () => app.back(), backLabel: picking ? 'the program' : 'the last screen' }),
    body: [
      h('p', { class: 'view-lead library-lead', key: 'lead' }, filtered
        ? `${shown.length} of ${plural(ALL.length, 'exercise')}`
        : picking
          ? `${plural(ALL.length, 'exercise')} for your rack. Tap one to add it; tap it again to take it out.`
          : `${plural(ALL.length, 'exercise')} for your rack, each with its drawing and the reason it is here. Tap one to open it.`),
      search,
      filters,
      results,
    ],
    bottom,
  };
}
