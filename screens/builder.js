/**
 * Putting a program together, the way a playlist is: its days across the top,
 * and under the day that is open its exercises, in the order they will be
 * done. Exercises are added from the library one at a time, and each can
 * then be given its own sets, reps and rest, moved up or down, or taken out.
 *
 * What is being built is a draft kept in the document (session.js), so it is
 * still there if the app is closed. Nothing follows it until it is saved.
 */

import { h, icon, counter, openSheet, confirmSheet, toast, flip, lessMotion } from '../ui.js';
import * as E from '../engine.js';
import * as S from '../session.js';
import { EXERCISES, LOAD_LABEL } from '../program.js';
import { PROGRAM_LIMITS } from '../model.js';
import { fmtClock, fmtMinutes } from '../format.js';
import { navBar, row, note } from './parts.js';
import { formWell } from './formview.js';
import { openLibrary } from './library.js';

/** What a day of the draft is called: its own name, or "Day" and a number no other day of it is using. */
const dayLabel = (draft, index) => S.draftDayNames(draft)[index];

/** The days are a row that slides sideways: after a change of day, the one that is open is brought into it. */
function showOpenDay() {
  requestAnimationFrame(() => {
    const open = document.querySelector('.daytabs .daytab.is-on');
    if (open) open.scrollIntoView({ block: 'nearest', inline: 'center', behavior: lessMotion() ? 'auto' : 'smooth' });
  });
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const prescription = (slot, exercise) => `${slot.sets} \u00d7 ${slot.lo}\u2013${slot.hi}${exercise.perSide ? ' per side' : ''}`;

/** Rough minutes for a day as it stands, the first lift with its warm-ups. */
function minutesOf(day) {
  return E.estimateMinutes(day.slots.map((slot, i) => ({
    sets: slot.sets, rest: slot.rest, perSide: EXERCISES[slot.exercise].perSide,
    warmups: i === 0 && EXERCISES[slot.exercise].load !== 'bodyweight' ? 2 : 0,
  })));
}

/* ---------------------------- one exercise in a day ---------------------------- */

function slotSheet(app, dayIndex, exerciseId) {
  openSheet((close, refresh) => {
    const day = app.doc.draft?.days[dayIndex];
    const at = day ? day.slots.findIndex((slot) => slot.exercise === exerciseId) : -1;
    if (at === -1) {
      return [
        h('h2', { class: 'sheet-title' }, 'No Longer in This Day'),
        h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Close')),
      ];
    }
    const slot = day.slots[at];
    const ex = EXERCISES[exerciseId];
    const set = (change) => { app.update((doc) => { S.draftSetSlot(doc, dayIndex, at, change); }); refresh(); };
    const [minSets, maxSets] = PROGRAM_LIMITS.sets;
    const [minReps, maxReps] = PROGRAM_LIMITS.reps;
    const [minRest, maxRest] = PROGRAM_LIMITS.rest;
    return [
      h('p', { class: 'sheet-kicker' }, `${dayLabel(app.doc.draft, dayIndex)} \u00b7 ${ex.group}`),
      h('h2', { class: 'sheet-title' }, ex.name),
      h('p', { class: 'sheet-meta' }, `${prescription(slot, ex)} \u00b7 Rest ${fmtClock(slot.rest)} \u00b7 ${LOAD_LABEL[ex.load]}`),
      formWell(ex),
      h('div', { class: 'group sheet-group' },
        row({
          title: 'Sets',
          trailing: counter({
            key: 'sets', text: String(slot.sets), label: 'sets', canDec: slot.sets > minSets, canInc: slot.sets < maxSets,
            onStep: (dir) => set({ sets: slot.sets + dir }),
          }),
        }),
        row({
          title: ex.perSide ? 'Fewest Reps per Side' : 'Fewest Reps',
          trailing: counter({
            key: 'lo', text: String(slot.lo), label: 'reps at the bottom of the range', canDec: slot.lo > minReps, canInc: slot.lo < slot.hi - 1,
            onStep: (dir) => set({ lo: slot.lo + dir }),
          }),
        }),
        row({
          title: ex.perSide ? 'Most Reps per Side' : 'Most Reps',
          trailing: counter({
            key: 'hi', text: String(slot.hi), label: 'reps at the top of the range', canDec: slot.hi > slot.lo + 1, canInc: slot.hi < maxReps,
            onStep: (dir) => set({ hi: slot.hi + dir }),
          }),
        }),
        row({
          title: 'Rest',
          trailing: counter({
            key: 'rest', text: fmtClock(slot.rest), label: 'seconds of rest', canDec: slot.rest - 15 >= minRest, canInc: slot.rest + 15 <= maxRest,
            onStep: (dir) => set({ rest: slot.rest + dir * 15 }),
          }),
        })),
      // What is said here is what the engine does: the goal is the top of the range, or more where the next weight is a big step up.
      note(ex.load === 'bodyweight'
        ? `When every set reaches ${slot.hi} reps, the app suggests a harder variation.`
        : `The app moves you to the next weight you can load once every set reaches its rep goal: ${slot.hi} reps, or more where the next weight is a big step up.`),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'confirm' }, onclick: () => close() }, 'Done'),
        h('button', {
          class: 'btn btn-quiet is-danger', type: 'button', dataset: { action: 'remove-slot' },
          onclick: () => {
            close();
            flip('.track[data-key]', () => app.update((doc) => { S.draftRemoveSlot(doc, dayIndex, exerciseId); }));
          },
        }, 'Remove from This Day')),
    ];
  }, { label: 'Sets, reps and rest' });
}

function track(app, dayIndex, slot, index, count) {
  const ex = EXERCISES[slot.exercise];
  const move = (to) => flip('.track[data-key]', () => app.update((doc) => { S.draftMoveSlot(doc, dayIndex, index, to); }));
  return h('li', { class: 'track', key: `track-${slot.exercise}`, dataset: { exercise: slot.exercise } },
    h('button', { class: 'track-main', type: 'button', dataset: { action: 'edit-slot' }, onclick: () => slotSheet(app, dayIndex, slot.exercise) },
      h('span', { class: 'track-no' }, String(index + 1)),
      h('span', { class: 'track-text' },
        h('span', { class: 'track-name' }, ex.name),
        h('span', { class: 'track-sub' }, `${prescription(slot, ex)} \u00b7 Rest ${fmtClock(slot.rest)}`))),
    h('button', {
      class: 'track-move', type: 'button', 'aria-label': `Move ${ex.name} up`, disabled: index === 0, dataset: { action: 'move-up' },
      onclick: () => move(index - 1),
    }, icon('up', 20)),
    h('button', {
      class: 'track-move', type: 'button', 'aria-label': `Move ${ex.name} down`, disabled: index === count - 1, dataset: { action: 'move-down' },
      onclick: () => move(index + 1),
    }, icon('drop', 20)));
}

/* ---------------------------- saving ---------------------------- */

async function save(app) {
  const doc = app.doc;
  const problem = S.draftProblem(doc);
  if (problem) {
    if (problem.why === 'name') {
      toast('Give the program a name');
      const field = document.querySelector('[data-field="program-name"]');
      if (field) field.focus();
    } else if (problem.why === 'empty') {
      app.update((d) => { d.draft.day = problem.day; });
      showOpenDay();
      // The last day cannot be removed, so that way out is offered only where there is another.
      toast(`Add an exercise to ${dayLabel(doc.draft, problem.day)}${doc.draft.days.length > 1 ? ', or remove the day' : ''}`);
    } else if (problem.why === 'busy') {
      toast('Finish your workout first');
    } else if (problem.why === 'full') {
      toast(`This phone keeps ${PROGRAM_LIMITS.programs} programs. Delete one first.`);
    }
    return;
  }
  const isNew = !S.customProgram(doc, doc.draft.id);
  // A program built during set-up is built to be followed: it becomes the choice there.
  const settingUp = !doc.setupComplete;
  let program = null;
  // Saved and left in one go: the screen that then slides away is the builder as it stood, not the one drawn once the draft is gone.
  app.update((d) => {
    program = S.saveDraft(d);
    if (!program) return;
    if (settingUp) S.setProfile(d, program.id);
    app.ui.stack.pop();
    app.entering('pop');
  });
  if (!program) return;
  if (settingUp || doc.settings.profile === program.id) { toast(isNew ? `${program.name} saved` : 'Program updated'); return; }
  if (isNew && !doc.activeSession) {
    const follow = await confirmSheet({
      title: `Follow ${program.name} now?`,
      message: doc.sessions.length
        ? `It is saved. If you follow it, your log and your weights are kept and your next workout will be ${program.days[0].name}.`
        : `It is saved. If you follow it, your next workout will be ${program.days[0].name}.`,
      confirm: 'Follow It', cancel: 'Not Now',
    });
    if (follow) {
      let followed = false;
      app.update((d) => { followed = S.setProfile(d, program.id); });
      if (followed) toast(`Now following ${program.name}`);
    }
    return;
  }
  toast('Program saved');
}

function leave(app) {
  const draft = app.doc.draft;
  // Nothing was put in it, or nothing was changed: there is nothing to keep. It is dropped and left in one go,
  // so that the screen that slides away is the builder as it stood.
  if (draft && !S.draftChanged(app.doc)) {
    app.update((doc) => { S.discardDraft(doc); app.ui.stack.pop(); app.entering('pop'); });
    return;
  }
  if (draft) toast(draft.id ? 'Your changes are kept until you save or discard them' : 'Kept as an unfinished program');
  app.back();
}

async function removeProgram(app, program) {
  const ok = await confirmSheet({
    title: `Delete ${program.name}?`,
    message: 'The workouts you logged with it stay in your log, and your weights are kept. The program itself cannot be brought back.',
    confirm: 'Delete Program', destructive: true,
  });
  if (!ok) return;
  let done = false;
  app.update((doc) => {
    done = S.deleteProgram(doc, program.id);
    if (done) { app.ui.stack.pop(); app.entering('pop'); }
  });
  if (done) toast(`${program.name} deleted`);
}

/* ---------------------------- screen ---------------------------- */

export function builderScreen(app) {
  const doc = app.doc;
  const draft = doc.draft;
  if (!draft) {
    return {
      key: 'builder-none',
      bar: navBar({ title: 'Program', onBack: () => app.back() }),
      body: h('div', { class: 'empty' }, 'There is no program being built.'),
    };
  }
  const dayIndex = Math.max(0, Math.min(draft.days.length - 1, draft.day));
  const day = draft.days[dayIndex];
  const saved = draft.id ? S.customProgram(doc, draft.id) : null;
  const followed = Boolean(saved) && doc.settings.profile === saved.id;
  const sets = day.slots.reduce((n, slot) => n + slot.sets, 0);
  const total = draft.days.reduce((n, d) => n + d.slots.reduce((m, slot) => m + slot.sets, 0), 0);

  const text = (field, value, most) => ({
    type: 'text', value, maxlength: String(most), autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
    dataset: { field },
    onkeydown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
  });

  const names = S.draftDayNames(draft);
  const tabs = h('div', { class: 'daytabs', role: 'tablist', 'aria-label': 'Days of the program' },
    draft.days.map((d, i) => h('button', {
      class: `daytab${i === dayIndex ? ' is-on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(i === dayIndex), key: `daytab-${i}`,
      dataset: { day: i }, onclick: () => { app.update((dd) => { dd.draft.day = i; }); showOpenDay(); },
    },
    h('span', { class: 'daytab-name' }, names[i]),
    h('span', { class: 'daytab-count' }, plural(d.slots.length, 'exercise')))),
    draft.days.length < PROGRAM_LIMITS.days
      ? h('button', {
        class: 'daytab is-add', type: 'button', key: 'daytab-add', 'aria-label': 'Add a day', dataset: { action: 'add-day' },
        onclick: () => { app.update((dd) => { S.draftAddDay(dd); }); showOpenDay(); },
      }, icon('plus', 20), h('span', { class: 'daytab-count' }, 'Add Day'))
      : null);

  const body = [
    h('header', { class: 'builder-head' },
      h('label', { class: 'field-label', for: 'program-name' }, 'Name'),
      h('input', {
        class: 'field', id: 'program-name', placeholder: 'Such as Push, Pull, Legs', 'aria-label': 'Name of the program', autocapitalize: 'words',
        ...text('program-name', draft.name, PROGRAM_LIMITS.name),
        oninput: (event) => { const value = event.currentTarget.value; app.update((dd) => { dd.draft.name = value.slice(0, PROGRAM_LIMITS.name); }); },
      })),

    tabs,

    h('section', { class: 'card builder-day', key: `bday-${dayIndex}`, dataset: { day: dayIndex } },
      h('input', {
        class: 'field field-title', placeholder: names[dayIndex], 'aria-label': 'Name of this day', autocapitalize: 'words',
        ...text('day-name', day.name, PROGRAM_LIMITS.dayName),
        oninput: (event) => { const value = event.currentTarget.value; app.update((dd) => { dd.draft.days[dayIndex].name = value.slice(0, PROGRAM_LIMITS.dayName); }); },
      }),
      h('p', { class: 'card-sub builder-sum' }, day.slots.length
        ? `${S.focusOf(day.slots)} \u00b7 ${plural(sets, 'set')} \u00b7 about ${fmtMinutes(minutesOf(day))}`
        : 'One workout. The app goes through the days in order.'),
      day.slots.length
        ? h('ol', { class: 'playlist' }, day.slots.map((slot, i) => track(app, dayIndex, slot, i, day.slots.length)))
        : h('p', { class: 'playlist-empty' }, 'Nothing here yet. Add exercises from the library, in the order you want to do them.'),
      h('button', {
        class: `btn ${day.slots.length ? 'btn-fill' : 'btn-primary'}`, type: 'button', dataset: { action: 'add-exercises' },
        onclick: () => openLibrary(app, { pick: true }),
      }, icon('plus', 18), 'Add Exercises'),
      draft.days.length > 1
        ? h('button', {
          class: 'btn-text is-danger builder-remove', type: 'button', dataset: { action: 'remove-day' },
          onclick: async () => {
            const ok = !day.slots.length || await confirmSheet({
              title: `Remove ${names[dayIndex]}?`, message: `Its ${plural(day.slots.length, 'exercise')} go with it.`,
              confirm: 'Remove Day', destructive: true,
            });
            if (ok) { app.update((dd) => { S.draftRemoveDay(dd, dayIndex); }); showOpenDay(); }
          },
        }, 'Remove This Day')
        : null),

    h('div', { class: 'page-notes' },
      note(`${plural(draft.days.length, 'day')}, ${plural(total, 'set')} a week. A full week is one workout of each day; the next workout is always the next day in order, whichever weekday it is.`),
      note('Tap an exercise to set its sets, reps and rest. The arrows move it up or down the day.'),
      followed ? note('This is the program you are following. Saving changes it from your next workout on.') : null),

    saved && !followed
      ? h('div', { class: 'builder-foot' }, h('button', { class: 'btn-text is-danger', type: 'button', dataset: { action: 'delete-program' }, onclick: () => removeProgram(app, saved) }, icon('trash', 18), 'Delete Program'))
      : null,
    saved && followed ? h('div', { class: 'page-notes' }, note('To delete this program, follow another one first.')) : null,
  ];

  return {
    key: 'builder',
    bar: navBar({
      title: saved ? 'Edit Program' : 'New Program',
      onBack: () => leave(app), backLabel: 'the programs',
      action: h('button', { class: 'nav-action', type: 'button', dataset: { action: 'save-program' }, onclick: () => save(app) }, 'Save'),
    }),
    body,
  };
}
