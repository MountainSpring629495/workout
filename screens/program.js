/** Program: the four days of the program the phone follows, with current targets, cues and alternates. */

import { h, icon, openSheet, toast } from '../ui.js';
import * as S from '../session.js';
import { EXERCISES, LOAD_LABEL } from '../program.js';
import { fmtClock, fmtMinutes, lb, setsText, breakdownText, fmtDate } from '../format.js';
import * as E from '../engine.js';
import { titleBar, navBar, chevron, note, group, row, section } from './parts.js';
import { formFigure, formWell } from './formview.js';
import { profileRow, editProgram } from './profile.js';
import { openLibrary } from './library.js';

function targetText(plan) {
  if (plan.exercise.load === 'bodyweight') return 'Bodyweight';
  // Nothing can be loaded for it: only a dumbbell lift with no dumbbells listed.
  if (plan.start == null) return 'Needs dumbbells';
  return plan.target != null ? lb(plan.target) : 'No target yet';
}

function exerciseSheet(app, dayId, slotIndex) {
  openSheet((close) => {
    const doc = app.doc;
    const day = S.dayById(doc, dayId);
    const plan = S.planSlot(doc, day, slotIndex);
    const ex = plan.exercise;
    const { sets, lo, hi, rest } = plan.prescribed;
    // What is prescribed is one line under the name, as on the workout itself. The rows are what changes.
    const meta = `${sets} \u00d7 ${lo}\u2013${hi}${ex.perSide ? ' per side' : ''} \u00b7 Rest ${fmtClock(rest)} \u00b7 ${LOAD_LABEL[ex.load]}`;
    const facts = [];
    if (ex.load !== 'bodyweight') {
      if (plan.target != null && plan.start != null) {
        const how = breakdownText(E.plateBreakdown(ex.load, plan.target, doc.settings), ex.one);
        facts.push(['Target', how ? `${lb(plan.target)} \u00b7 ${how}` : lb(plan.target)]);
        if (plan.step.atMax) facts.push(['Goal', 'The heaviest weight you can load, so add reps']);
        else if (plan.step.stepTooLarge) facts.push(['Goal', `Next weight up is ${lb(plan.step.W2)}, too big a jump. Smaller plates would help.`]);
        else facts.push(['Goal', `${plan.step.repGoal} reps on every set, then ${lb(plan.step.W2)}`]);
      } else if (plan.start == null) {
        facts.push(['Target', 'No dumbbells are listed. Add yours in Settings, under Equipment.']);
      } else {
        facts.push(['Target', 'Set by your first session']);
      }
    } else {
      facts.push(['Goal', `${hi} reps on every set`]);
    }
    if (plan.last) facts.push(['Last Time', `${setsText(plan.last.entry.sets, ex.load === 'bodyweight')} \u00b7 ${fmtDate(plan.last.session.startedAt, { day: 'numeric', month: 'short' })}`]);

    const other = plan.swapped ? EXERCISES[plan.slot.exercise] : plan.alternate;
    const active = doc.activeSession?.dayId === dayId ? doc.activeSession : null;
    const started = Boolean(active?.entries.find((e) => e.slot === slotIndex)?.sets.some((set) => set.doneAt));
    let blocked = null;
    if (started) blocked = 'A set of this exercise is already logged in the workout in progress.';
    else if (other && !plan.swapped && !plan.alternateAvailable) blocked = 'List your dumbbell weights in Settings to use it.';

    return [
      h('p', { class: 'sheet-kicker' }, `${day.name} \u00b7 ${ex.group}`),
      h('h2', { class: 'sheet-title' }, ex.name),
      h('p', { class: 'sheet-meta' }, meta),
      formWell(ex),
      h('ul', { class: 'cues-list' }, ex.cues.map((cue) => h('li', null, cue))),
      h('dl', { class: 'facts is-sheet' }, facts.map(([term, value]) => h('div', { class: 'fact' }, h('dt', null, term), h('dd', null, value)))),
      other ? h('div', { class: 'swap-card' },
        h('div', { class: 'swap-figure' }, formFigure(other.id, { label: `How the ${other.name} moves` })),
        h('p', { class: 'swap-label' }, plan.swapped ? 'Original Exercise' : 'Alternate'),
        h('p', { class: 'swap-name' }, other.name),
        // The drawing says what the other lift is; its set-up is shown once it is the one in use.
        blocked ? h('p', { class: 'swap-setup' }, blocked) : null,
        h('button', {
          class: 'btn btn-fill btn-small', type: 'button', disabled: Boolean(blocked), dataset: { action: 'swap' },
          onclick: () => {
            let ok = false;
            app.update((d) => { ok = S.swapSlot(d, dayId, slotIndex); });
            close();
            if (ok) toast(`${day.name} now uses ${other.name}`);
          },
        }, icon('swap', 18), plan.swapped ? 'Switch Back' : 'Use This Instead')) : null,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close() }, 'Close')),
    ];
  }, { label: 'Exercise details' });
}

function dayCard(app, day, isNext) {
  const plan = S.planDay(app.doc, day);
  const sets = plan.reduce((n, p) => n + p.prescribed.sets, 0);
  return h('section', { class: 'card day', key: `day-${day.id}`, dataset: { day: day.id } },
    h('div', { class: 'day-head' },
      h('div', { class: 'day-title' },
        h('h2', { class: 'day-name' }, day.name),
        isNext ? h('span', { class: 'pill is-on' }, 'Next') : null),
      h('p', { class: 'card-sub' }, `${day.focus} \u00b7 ${sets} ${sets === 1 ? 'set' : 'sets'} \u00b7 about ${fmtMinutes(S.dayEstimateMinutes(app.doc, day))}`)),
    h('ol', { class: 'slots' }, plan.map((p, i) => h('li', null,
      h('button', { class: 'slot', type: 'button', dataset: { slot: i }, onclick: () => exerciseSheet(app, day.id, i) },
        h('span', { class: 'slot-text' },
          h('span', { class: 'slot-name' }, p.exercise.name, p.swapped ? h('span', { class: 'tag' }, 'Alternate') : null),
          h('span', { class: 'slot-sub' }, `${p.prescribed.sets} \u00d7 ${p.prescribed.lo}\u2013${p.prescribed.hi}${p.exercise.perSide ? ' per side' : ''}`)),
        h('span', { class: `slot-target${p.target == null && p.exercise.load !== 'bodyweight' ? ' is-empty' : ''}` }, targetText(p)),
        chevron())))));
}

export function programScreen(app) {
  const program = S.programOf(app.doc);
  const next = S.nextDay(app.doc);
  const easing = app.doc.settings.easeIn && program.days.some((day) => S.completionsOf(app.doc, day.id) < 2);
  // Only a place that has an alternate has one to show.
  const swaps = program.days.some((day) => day.slots.some((slot) => slot.alternate));
  return {
    bar: navBar({ title: 'Program', large: true }),
    body: [
      titleBar({ title: 'Program', eyebrow: program.eyebrow }),
      program.days.map((day) => dayCard(app, day, day.id === next.id)),
      h('div', { class: 'page-notes' },
        note(`${program.note} Tap an exercise for its cues${swaps ? ', its target and its alternate' : ' and its target'}.`),
        easing ? note('Ease-in is on: until a day has been done twice, its 3-set exercises show 2 sets.') : null),
      // The way to another program, to change this one where it is the owner's own, and to the library.
      section(null, group(
        profileRow(app),
        program.custom ? row({ title: `Edit ${program.name}`, lead: icon('edit', 24), action: 'edit-program', onClick: () => editProgram(app, program.id) }) : null,
        row({ title: 'Exercise Library', lead: icon('library', 24), action: 'library', onClick: () => openLibrary(app) }))),
    ],
  };
}
