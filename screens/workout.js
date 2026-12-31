/**
 * The workout: the exercise list with the current exercise open, one row per
 * set, and the rest timer. A workout that goes to plan takes one tap per set.
 */

import { h, icon, stepper, openSheet, confirmSheet, toast, flip } from '../ui.js';
import * as E from '../engine.js';
import * as S from '../session.js';
import { EXERCISES } from '../program.js';
import { fmtClock, fmtWeight, lb, setsText, breakdownText } from '../format.js';
import { navBar } from './parts.js';
import { formFigure, formWell, replayForm } from './formview.js';

const START_TIP = 'Choose a weight you could lift for 3 or 4 more reps than the top of the range. If a set feels too easy, add weight for the next set.';
const CABLE_NOTE = 'At 2:1, a single handle feels like roughly half the selected weight.';

const clampWeight = (n) => Math.round(Math.max(0, Math.min(2000, n)) * 100) / 100;

/* ---------------------------- guidance ---------------------------- */

/** What to load, what happened last time, and what to aim for. */
function guidance(entry, v) {
  const { hi } = entry.prescribed;
  const rows = [];
  const firstTime = !v.bodyweight && v.record?.target == null;
  if (v.bodyweight) {
    rows.push(['Load', 'Bodyweight, reps only']);
    if (v.last) rows.push(['Last Time', setsText(v.last.entry.sets, true)]);
    rows.push(['Goal', `${hi} reps on every set`]);
  } else if (v.list.length === 0) {
    // A dumbbell lift in a program of the owner's own, with the dumbbells since taken off the list.
    rows.push(['Load', 'No dumbbells are listed. Add yours in Settings, under Equipment, or type the weight you use.']);
    if (v.last) rows.push(['Last Time', setsText(v.last.entry.sets)]);
  } else {
    const how = breakdownText(v.breakdown, v.exercise.one) || 'Not one of your standard loads';
    rows.push(['Load', h('span', null, h('strong', { class: 'load-weight' }, lb(v.weight)), ` \u00b7 ${how}`)]);
    if (v.last) rows.push(['Last Time', setsText(v.last.entry.sets)]);
    if (firstTime) rows.push(['First Time', START_TIP]);
    // While a starting weight is still being found, advice about the step up would only distract.
    if (v.step.atMax) { if (!firstTime) rows.push(['Goal', 'This is the heaviest weight you can load, so add reps']); }
    else if (v.step.stepTooLarge) { if (!firstTime) rows.push(['Goal', `The next weight up is ${lb(v.step.W2)}, too big a jump. Smaller plates would let you move on.`]); }
    else rows.push(['Goal', `${v.step.repGoal} reps on every set, then ${lb(v.step.W2)}`]);
  }
  return [
    h('dl', { class: 'facts' }, rows.map(([term, value]) => h('div', { class: 'fact' }, h('dt', null, term), h('dd', null, value)))),
    v.exercise.load === 'cable' ? h('p', { class: 'fineprint' }, CABLE_NOTE) : null,
  ];
}

function cues(v) {
  return h('div', { class: 'cues' },
    h('ul', { class: 'cues-list' }, v.exercise.cues.map((cue) => h('li', null, cue))));
}

function warmups(app, entry, ei) {
  return h('div', { class: 'warmups' },
    h('span', { class: 'warmups-label' }, 'Warm-Up'),
    h('div', { class: 'chips' }, entry.warmups.map((w, wi) => h('button', {
      class: `chip${w.done ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(w.done), dataset: { warmup: wi },
      onclick: () => app.update((doc) => S.toggleWarmup(doc, ei, wi)),
    }, w.done ? icon('check', 16) : null, `${fmtWeight(w.weight)} \u00d7 ${w.reps}`))));
}

/* ---------------------------- set rows ---------------------------- */

function setRow(app, ei, set, si, v, current) {
  const done = Boolean(set.doneAt);
  const list = v.list;
  const weightControl = v.bodyweight
    ? h('span', { class: 'set-bw', key: 'w' }, 'Bodyweight')
    : stepper({
      key: 'w', text: fmtWeight(set.weight), label: `weight for set ${si + 1}`, decimal: true,
      canDec: E.nextBelow(list, set.weight) != null,
      canInc: E.nextAbove(list, set.weight) != null,
      onStep: (dir) => app.update((doc) => {
        const now = doc.activeSession.entries[ei].sets[si].weight;
        const next = dir > 0 ? E.nextAbove(list, now) : E.nextBelow(list, now);
        if (next != null) S.setWeight(doc, ei, si, next);
      }),
      onType: (n) => app.update((doc) => S.setWeight(doc, ei, si, clampWeight(n))),
      onBlur: () => app.render(),
    });
  return h('div', { class: `set${done ? ' is-done' : ''}${current ? ' is-current' : ''}`, key: `set-${si}`, dataset: { set: si } },
    h('span', { class: 'set-no' }, String(si + 1)),
    weightControl,
    stepper({
      key: 'r', text: String(set.reps), label: `reps for set ${si + 1}`,
      canDec: set.reps > 0, canInc: set.reps < 999,
      onStep: (dir) => app.update((doc) => S.setReps(doc, ei, si, doc.activeSession.entries[ei].sets[si].reps + dir)),
      onType: (n) => app.update((doc) => S.setReps(doc, ei, si, n)),
      onBlur: () => app.render(),
    }),
    h('button', {
      class: `check${done ? ' is-done' : ''}`, type: 'button', 'aria-pressed': String(done),
      'aria-label': done ? `Set ${si + 1} done. Tap to undo.` : `Complete set ${si + 1}`,
      dataset: { action: 'complete' },
      onclick: () => {
        // A lift with a weight on it is not logged at no weight (a dumbbell lift with no dumbbells listed starts there).
        if (!done && !v.bodyweight && !(set.weight > 0)) { toast('Enter the weight first'); return; }
        app.toggleSet(ei, si);
      },
    }, icon('check', 24)));
}

/* ---------------------------- exercise cards ---------------------------- */

function prescription(entry, exercise) {
  const { sets, lo, hi } = entry.prescribed;
  return `${sets} \u00d7 ${lo}\u2013${hi}${exercise.perSide ? ' per side' : ''}`;
}

function openCard(app, entry, ei) {
  const v = S.entryView(app.doc, entry);
  const ex = v.exercise;
  const extra = entry.sets.length > entry.prescribed.sets && !entry.sets[entry.sets.length - 1].doneAt;
  const showCues = Boolean(app.ui.cuesOpen[entry.exerciseId]);
  // The set to do next stands out; the others are quiet until their turn.
  const next = entry.sets.findIndex((set) => !set.doneAt);
  return h('section', { class: 'card ex is-open', key: `ex-${ei}`, dataset: { exercise: entry.exerciseId, index: ei } },
    h('div', { class: 'ex-head' },
      h('div', { class: 'ex-titles' },
        h('h2', { class: 'ex-name' }, ex.name),
        h('p', { class: 'ex-meta' }, `${prescription(entry, ex)} \u00b7 Rest ${fmtClock(entry.prescribed.rest)}`)),
      h('div', { class: 'ex-tools' },
        h('button', {
          class: `icon-btn is-plain cues-toggle${showCues ? ' is-on' : ''}`, type: 'button', 'aria-expanded': String(showCues), 'aria-label': 'How to do it',
          onclick: () => flip('.ex[data-key]', () => app.view((ui) => { ui.cuesOpen[entry.exerciseId] = !showCues; })),
        }, icon('info', 24)),
        v.alternate
          ? h('button', { class: 'icon-btn is-plain', type: 'button', 'aria-label': 'Swap exercise', dataset: { action: 'swap' }, onclick: () => swapSheet(app, ei) }, icon('swap', 24))
          : null)),
    formWell(ex),
    showCues ? cues(v) : null,
    guidance(entry, v),
    entry.warmups.length ? warmups(app, entry, ei) : null,
    h('div', { class: `sets${v.bodyweight ? ' is-bodyweight' : ''}` },
      h('div', { class: 'sets-head', 'aria-hidden': 'true' },
        h('span', null, 'Set'),
        h('span', null, v.bodyweight ? '' : ex.load === 'dumbbell' && !ex.one ? 'lb each' : 'lb'),
        h('span', null, ex.perSide ? 'Reps per side' : 'Reps'),
        h('span', null)),
      entry.sets.map((set, si) => setRow(app, ei, set, si, v, si === next))),
    h('div', { class: 'ex-actions' },
      h('button', { class: 'btn-text', type: 'button', dataset: { action: 'add-set' }, onclick: () => flip('.ex[data-key]', () => app.update((doc) => S.addSet(doc, ei))) }, icon('plus', 18), 'Add Set'),
      extra ? h('button', { class: 'btn-text is-muted', type: 'button', dataset: { action: 'remove-set' }, onclick: () => flip('.ex[data-key]', () => app.update((doc) => S.removeExtraSet(doc, ei))) }, 'Remove Set') : null));
}

function closedCard(app, entry, ei) {
  const v = S.entryView(app.doc, entry);
  const done = entry.sets.filter((s) => s.doneAt);
  const status = v.complete ? 'done' : v.started ? 'part' : 'todo';
  let sub;
  if (done.length) {
    sub = setsText(done, v.bodyweight);
    if (!v.complete) sub += ` \u00b7 ${done.length} of ${entry.sets.length} sets`;
  } else {
    sub = prescription(entry, v.exercise);
    if (!v.bodyweight && v.record?.target != null) sub += ` \u00b7 ${lb(v.weight)}`;
  }
  return h('section', { class: `ex is-closed is-${status}`, key: `ex-${ei}`, dataset: { exercise: entry.exerciseId, index: ei } },
    // The list rearranges itself around the one that opens: the rows slide to their new places.
    h('button', { class: 'ex-row', type: 'button', 'aria-expanded': 'false', onclick: () => flip('.ex[data-key]', () => app.update((doc) => S.openEntry(doc, ei))) },
      h('span', { class: 'ex-badge' }, v.complete ? icon('check', 16) : String(ei + 1)),
      h('span', { class: 'ex-row-text' },
        h('span', { class: 'ex-row-name' }, v.exercise.name),
        h('span', { class: 'ex-row-sub' }, sub)),
      h('span', { class: 'ex-row-chevron' }, icon('down', 16))));
}

/** The exercises in order: the open one as a card, those before and after it as two quiet lists. */
function exerciseList(app, active) {
  const before = [];
  const after = [];
  let open = null;
  active.entries.forEach((entry, ei) => {
    if (ei === active.open) open = openCard(app, entry, ei);
    else (open ? after : before).push(closedCard(app, entry, ei));
  });
  return h('div', { class: 'ex-list' },
    before.length ? h('div', { class: 'group ex-group', key: 'ex-before' }, before) : null,
    open,
    after.length ? h('div', { class: 'group ex-group', key: 'ex-after' }, after) : null);
}

/* ---------------------------- swap ---------------------------- */

function swapSheet(app, ei) {
  openSheet((close) => {
    const entry = app.doc.activeSession.entries[ei];
    const v = S.entryView(app.doc, entry);
    const other = v.swapped ? EXERCISES[v.slot.exercise] : v.alternate;
    let blocked = null;
    if (v.started) blocked = 'You have already logged a set of this exercise today, so it cannot be swapped now.';
    else if (!v.swapped && !v.alternateAvailable) blocked = 'List your dumbbell weights in Settings to use this exercise.';
    return [
      h('h2', { class: 'sheet-title' }, v.swapped ? 'Switch back?' : 'Swap Exercise'),
      h('div', { class: 'swap-card' },
        h('div', { class: 'swap-figure' }, formFigure(other.id, { label: `How the ${other.name} moves` })),
        h('p', { class: 'swap-name' }, other.name),
        h('p', { class: 'swap-setup' }, other.setup)),
      h('p', { class: 'sheet-text' }, blocked || 'It keeps its own weights and progress. The swap stays in place for future sessions until you switch back.'),
      h('div', { class: 'sheet-actions' },
        h('button', {
          class: 'btn btn-primary', type: 'button', disabled: Boolean(blocked), dataset: { action: 'confirm' },
          onclick: () => {
            const day = app.doc.activeSession.dayId;
            let ok = false;
            app.update((doc) => { ok = S.swapSlot(doc, day, entry.slot); });
            close();
            if (ok) {
              // The sheet has been showing this lift for a while: on the card it is shown from the start.
              replayForm(other.id);
              toast(`Now doing ${other.name}`);
            }
          },
        }, `Use ${other.name}`),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel')),
    ];
  }, { label: 'Swap Exercise' });
}

/* ---------------------------- finishing ---------------------------- */

async function finish(app) {
  const p = S.activeProgress(app.doc.activeSession);
  if (p.done === 0) {
    const discard = await confirmSheet({
      title: 'Nothing Logged Yet',
      message: 'No sets are ticked, so there is nothing to save. Discard this workout?',
      confirm: 'Discard Workout', cancel: 'Keep Going', destructive: true,
    });
    if (discard) app.discardWorkout();
    return;
  }
  if (p.done < p.planned) {
    const left = p.planned - p.done;
    const ok = await confirmSheet({
      title: `Finish with ${left} ${left === 1 ? 'set' : 'sets'} not done?`,
      message: 'Sets that are not ticked are left out. An exercise with no ticked sets keeps its target.',
      confirm: 'Finish Workout', cancel: 'Keep Going',
    });
    if (!ok) return;
  }
  app.finishWorkout();
}

async function discard(app) {
  const ok = await confirmSheet({
    title: 'Discard this workout?',
    message: 'The sets you have ticked will not be saved, and this workout stays next in the rotation.',
    confirm: 'Discard Workout', cancel: 'Keep Going', destructive: true,
  });
  if (ok) app.discardWorkout();
}

/* ---------------------------- rest timer ---------------------------- */

function restBar(app, rest) {
  const over = rest.phase === 'over';
  const name = EXERCISES[rest.exerciseId]?.name || '';
  return h('div', { class: `rest${over ? ' is-over' : ''}`, role: 'timer', 'aria-label': 'Rest timer' },
    h('div', { class: 'rest-row' },
      h('div', { class: 'rest-main' },
        h('span', { class: 'rest-time', id: 'rest-time' }, over ? 'Go' : fmtClock(rest.remaining)),
        h('span', { class: 'rest-label' }, over ? 'Rest is over' : `Rest \u00b7 ${name}`)),
      over
        ? h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-dismiss' }, onclick: () => app.skipRest() }, 'OK')
        : [
          h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-add' }, onclick: () => app.extendRest(30) }, '+30 s'),
          h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-skip' }, onclick: () => app.skipRest() }, 'Skip'),
        ]),
    h('div', { class: 'rest-track' },
      h('div', { class: 'rest-fill', id: 'rest-fill', style: { transform: `scaleX(${over ? 0 : rest.fraction.toFixed(4)})` } })));
}

/* ---------------------------- screen ---------------------------- */

export function workoutScreen(app) {
  const active = app.doc.activeSession;
  if (!active) {
    return {
      key: 'workout-none',
      bar: navBar({ title: 'Workout', onBack: () => app.home('today'), backLabel: 'Today' }),
      body: h('div', { class: 'empty' }, 'No workout in progress.'),
    };
  }
  const day = S.dayById(app.doc, active.dayId) || { name: S.dayNameOf(app.doc, active) };
  const p = S.activeProgress(active);
  const now = app.now();
  const rest = S.restView(active, now);
  const allDone = p.done >= p.planned;

  const bar = navBar({
    title: day.name,
    sub: [h('span', { id: 'elapsed' }, fmtClock((now - Date.parse(active.startedAt)) / 1000)), ` \u00b7 ${p.done} of ${p.planned} sets`],
    onBack: () => app.home('today'),
    backLabel: 'Today',
    action: h('button', { class: 'nav-action', type: 'button', dataset: { action: 'finish-top' }, onclick: () => finish(app) }, 'Finish'),
  });

  const body = [
    h('div', { class: 'meter', role: 'progressbar', 'aria-label': 'Sets done', 'aria-valuemin': '0', 'aria-valuemax': String(p.planned), 'aria-valuenow': String(p.done) },
      h('div', { class: 'meter-fill', style: { transform: `scaleX(${p.planned ? (p.done / p.planned).toFixed(4) : 0})` } })),
    exerciseList(app, active),
    h('div', { class: 'workout-end' },
      h('button', { class: `btn ${allDone ? 'btn-primary' : 'btn-fill'}`, type: 'button', dataset: { action: 'finish' }, onclick: () => finish(app) }, 'Finish Workout'),
      h('button', { class: 'btn-text is-danger', type: 'button', dataset: { action: 'discard' }, onclick: () => discard(app) }, 'Discard Workout')),
  ];

  return { key: 'workout', bar, body, bottom: rest.phase === 'none' ? null : restBar(app, rest) };
}
