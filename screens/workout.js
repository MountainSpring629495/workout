/**
 * The workout: the exercise list with the current exercise open, one row per
 * set, and the rest timer. A workout that goes to plan takes one tap per set.
 */

import { h, icon, stepper, openSheet, confirmSheet, toast } from '../ui.js';
import * as E from '../engine.js';
import * as S from '../session.js';
import { EXERCISES, dayById } from '../program.js';
import { fmtClock, fmtWeight, lb, setsText, breakdownText } from '../format.js';
import { navBar } from './parts.js';

const START_TIP = 'Choose a weight you could lift for 3 or 4 more reps than the top of the range. If a set feels too easy, add weight for the next set.';
const CABLE_NOTE = 'At 2:1, a single handle feels like roughly half the selected weight.';

const clampWeight = (n) => Math.round(Math.max(0, Math.min(2000, n)) * 100) / 100;

/* ---------------------------- guidance ---------------------------- */

function guidance(entry, v) {
  const { hi } = entry.prescribed;
  const rows = [];
  const firstTime = !v.bodyweight && v.record?.target == null;
  if (v.bodyweight) {
    rows.push(['Load', 'Bodyweight, reps only']);
    if (v.last) rows.push(['Last time', setsText(v.last.entry.sets, true)]);
    rows.push(['Goal', `${hi} reps on every set`]);
  } else {
    const how = breakdownText(v.breakdown) || 'Not one of your standard loads';
    rows.push(['Load', h('span', null, h('strong', { class: 'load-weight' }, lb(v.weight)), ` \u00b7 ${how}`)]);
    if (v.last) rows.push(['Last time', setsText(v.last.entry.sets)]);
    // While a starting weight is still being found, advice about the step up would only distract.
    if (v.step.atMax) { if (!firstTime) rows.push(['Goal', 'This is the heaviest weight you can load, so add reps']); }
    else if (v.step.stepTooLarge) { if (!firstTime) rows.push(['Goal', `The next weight up is ${lb(v.step.W2)}, too big a jump. Smaller plates would let you move on.`]); }
    else rows.push(['Goal', `${v.step.repGoal} reps on every set, then ${lb(v.step.W2)}`]);
  }
  return h('div', { class: 'guide' },
    firstTime ? h('p', { class: 'tip' }, START_TIP) : null,
    h('dl', { class: 'facts' }, rows.map(([term, value]) => h('div', { class: 'fact' }, h('dt', null, term), h('dd', null, value)))),
    v.exercise.load === 'cable' ? h('p', { class: 'fineprint' }, CABLE_NOTE) : null);
}

function cues(app, entry, v) {
  const open = Boolean(app.ui.cuesOpen[entry.exerciseId]);
  return h('div', { class: `cues${open ? ' is-open' : ''}` },
    h('button', {
      class: 'cues-toggle', type: 'button', 'aria-expanded': String(open),
      onclick: () => app.view((ui) => { ui.cuesOpen[entry.exerciseId] = !open; }),
    }, 'How to do it', icon('down', 18)),
    open ? h('div', { class: 'cues-body' },
      h('p', { class: 'cues-setup' }, h('strong', null, 'Setup: '), v.exercise.setup),
      h('ul', { class: 'cues-list' }, v.exercise.cues.map((cue) => h('li', null, cue)))) : null);
}

function warmups(app, entry, ei) {
  return h('div', { class: 'warmups' },
    h('span', { class: 'warmups-label' }, 'Warm-up'),
    h('div', { class: 'chips' }, entry.warmups.map((w, wi) => h('button', {
      class: `chip${w.done ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(w.done), dataset: { warmup: wi },
      onclick: () => app.update((doc) => S.toggleWarmup(doc, ei, wi)),
    }, w.done ? icon('check', 16) : null, `${fmtWeight(w.weight)} \u00d7 ${w.reps}`))));
}

/* ---------------------------- set rows ---------------------------- */

function setRow(app, ei, set, si, v) {
  const done = Boolean(set.doneAt);
  const list = v.list;
  const weightControl = v.bodyweight
    ? h('span', { class: 'set-bw', key: 'w' }, 'Bodyweight')
    : stepper({
      key: 'w', text: fmtWeight(set.weight), label: `weight for set ${si + 1}`, decimal: true,
      canDec: E.nextBelow(list, set.weight) != null,
      canInc: E.nextAbove(list, set.weight) != null,
      onStep: (dir) => app.update((doc) => {
        const current = doc.activeSession.entries[ei].sets[si].weight;
        const next = dir > 0 ? E.nextAbove(list, current) : E.nextBelow(list, current);
        if (next != null) S.setWeight(doc, ei, si, next);
      }),
      onType: (n) => app.update((doc) => S.setWeight(doc, ei, si, clampWeight(n))),
      onBlur: () => app.render(),
    });
  return h('div', { class: `set${done ? ' is-done' : ''}`, key: `set-${si}`, dataset: { set: si } },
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
      onclick: () => app.toggleSet(ei, si),
    }, icon('check', 26)));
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
  return h('section', { class: 'card ex is-open', key: `ex-${ei}`, dataset: { exercise: entry.exerciseId, index: ei } },
    h('div', { class: 'ex-head' },
      h('div', { class: 'ex-titles' },
        h('h2', { class: 'ex-name' }, ex.name),
        h('p', { class: 'ex-meta' }, `${prescription(entry, ex)} \u00b7 rest ${fmtClock(entry.prescribed.rest)}`)),
      v.alternate
        ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Swap exercise', dataset: { action: 'swap' }, onclick: () => swapSheet(app, ei) }, icon('swap', 22))
        : null),
    guidance(entry, v),
    cues(app, entry, v),
    entry.warmups.length ? warmups(app, entry, ei) : null,
    h('div', { class: `sets${v.bodyweight ? ' is-bodyweight' : ''}` },
      h('div', { class: 'sets-head', 'aria-hidden': 'true' },
        h('span', null, 'Set'),
        h('span', null, v.bodyweight ? '' : ex.load === 'dumbbell' ? 'Each (lb)' : 'Weight (lb)'),
        h('span', null, ex.perSide ? 'Reps per side' : 'Reps'),
        h('span', null, 'Done')),
      entry.sets.map((set, si) => setRow(app, ei, set, si, v))),
    h('div', { class: 'ex-actions' },
      h('button', { class: 'btn-text', type: 'button', dataset: { action: 'add-set' }, onclick: () => app.update((doc) => S.addSet(doc, ei)) }, icon('plus', 18), 'Add set'),
      extra ? h('button', { class: 'btn-text is-muted', type: 'button', onclick: () => app.update((doc) => S.removeExtraSet(doc, ei)) }, 'Remove set') : null));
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
  return h('section', { class: `card ex is-closed is-${status}`, key: `ex-${ei}`, dataset: { exercise: entry.exerciseId, index: ei } },
    h('button', { class: 'ex-row', type: 'button', 'aria-expanded': 'false', onclick: () => app.update((doc) => S.openEntry(doc, ei)) },
      h('span', { class: 'ex-badge' }, v.complete ? icon('check', 18) : String(ei + 1)),
      h('span', { class: 'ex-row-text' },
        h('span', { class: 'ex-row-name' }, v.exercise.name),
        h('span', { class: 'ex-row-sub' }, sub)),
      h('span', { class: 'ex-row-chevron' }, icon('down', 20))));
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
      h('h2', { class: 'sheet-title' }, v.swapped ? 'Switch back?' : 'Swap exercise'),
      h('div', { class: 'swap-card' },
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
            if (ok) toast(`Now doing ${other.name}`);
          },
        }, `Use ${other.name}`),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel')),
    ];
  }, { label: 'Swap exercise' });
}

/* ---------------------------- finishing ---------------------------- */

async function finish(app) {
  const p = S.activeProgress(app.doc.activeSession);
  if (p.done === 0) {
    const discard = await confirmSheet({
      title: 'Nothing logged yet',
      message: 'No sets are ticked, so there is nothing to save. Discard this workout?',
      confirm: 'Discard workout', cancel: 'Keep going', destructive: true,
    });
    if (discard) app.discardWorkout();
    return;
  }
  if (p.done < p.planned) {
    const left = p.planned - p.done;
    const ok = await confirmSheet({
      title: `Finish with ${left} ${left === 1 ? 'set' : 'sets'} not done?`,
      message: 'Sets that are not ticked are left out. An exercise with no ticked sets keeps its target.',
      confirm: 'Finish workout', cancel: 'Keep going',
    });
    if (!ok) return;
  }
  app.finishWorkout();
}

async function discard(app) {
  const ok = await confirmSheet({
    title: 'Discard this workout?',
    message: 'The sets you have ticked will not be saved, and this workout stays next in the rotation.',
    confirm: 'Discard workout', cancel: 'Keep going', destructive: true,
  });
  if (ok) app.discardWorkout();
}

/* ---------------------------- rest timer ---------------------------- */

function restBar(app, rest) {
  const over = rest.phase === 'over';
  const name = EXERCISES[rest.exerciseId]?.name || '';
  return h('div', { class: `rest${over ? ' is-over' : ''}`, role: 'timer', 'aria-label': 'Rest timer' },
    h('div', { class: 'rest-track' },
      h('div', { class: 'rest-fill', id: 'rest-fill', style: { transform: `scaleX(${over ? 0 : rest.fraction.toFixed(4)})` } })),
    h('div', { class: 'rest-row' },
      h('div', { class: 'rest-main' },
        h('span', { class: 'rest-time', id: 'rest-time' }, over ? 'Go' : fmtClock(rest.remaining)),
        h('span', { class: 'rest-label' }, over ? 'Rest is over' : `Rest \u00b7 ${name}`)),
      over
        ? h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-dismiss' }, onclick: () => app.skipRest() }, 'OK')
        : [
          h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-add' }, onclick: () => app.extendRest(30) }, '+30 s'),
          h('button', { class: 'btn btn-small btn-fill', type: 'button', dataset: { action: 'rest-skip' }, onclick: () => app.skipRest() }, 'Skip'),
        ]));
}

/* ---------------------------- screen ---------------------------- */

export function workoutScreen(app) {
  const active = app.doc.activeSession;
  if (!active) return { key: 'workout-none', body: h('div', { class: 'empty' }, 'No workout in progress.') };
  const day = dayById(active.dayId);
  const p = S.activeProgress(active);
  const now = app.now();
  const rest = S.restView(active, now);
  const allDone = p.done >= p.planned;

  const body = [
    navBar({
      title: day.name,
      sub: [h('span', { id: 'elapsed' }, fmtClock((now - Date.parse(active.startedAt)) / 1000)), ` \u00b7 ${p.done} of ${p.planned} sets`],
      onBack: () => app.home('today'),
      backLabel: 'Today',
      action: h('button', { class: 'nav-action', type: 'button', dataset: { action: 'finish-top' }, onclick: () => finish(app) }, 'Finish'),
    }),
    h('div', { class: 'meter', role: 'progressbar', 'aria-label': 'Sets done', 'aria-valuemin': '0', 'aria-valuemax': String(p.planned), 'aria-valuenow': String(p.done) },
      h('div', { class: 'meter-fill', style: { transform: `scaleX(${p.planned ? (p.done / p.planned).toFixed(4) : 0})` } })),
    h('div', { class: 'ex-list' },
      active.entries.map((entry, ei) => (ei === active.open ? openCard(app, entry, ei) : closedCard(app, entry, ei)))),
    h('div', { class: 'workout-end' },
      h('button', { class: `btn ${allDone ? 'btn-primary' : 'btn-fill'}`, type: 'button', dataset: { action: 'finish' }, onclick: () => finish(app) }, 'Finish workout'),
      h('button', { class: 'btn-text is-danger', type: 'button', dataset: { action: 'discard' }, onclick: () => discard(app) }, 'Discard workout')),
  ];

  return { key: 'workout', body, bottom: rest.phase === 'none' ? null : restBar(app, rest) };
}
