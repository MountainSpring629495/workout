// The figures behind the Progress screens, worked out from logs whose answers are known.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDoc } from '../model.js';
import * as S from '../session.js';
import * as E from '../engine.js';
import * as A from '../analytics.js';
import { localDateKey } from '../format.js';

// Midday UTC on a Monday: the same calendar day in every time zone a phone is likely to be in.
const T0 = Date.parse('2027-01-04T12:00:00Z');
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const day = (n) => T0 + n * DAY;
const key = (n) => localDateKey(day(n));

/** Start the next workout, change it with `edit`, tick every set a minute apart, and finish it. */
function log(doc, startMs, edit, minutes) {
  S.startSession(doc, iso(startMs));
  if (edit) edit(doc.activeSession);
  let t = startMs;
  doc.activeSession.entries.forEach((entry, ei) => entry.sets.forEach((_, si) => { t += 60000; S.toggleSet(doc, ei, si, t); }));
  return S.finishSession(doc, iso(minutes ? startMs + minutes * 60000 : t + 60000));
}

/** Give every set of one exercise the same reps. */
const reps = (exerciseId, n) => (active) => {
  for (const entry of active.entries) if (entry.exerciseId === exerciseId) for (const set of entry.sets) set.reps = n;
};

/** Workouts on consecutive days from the first Monday. `edits` gives a change for a workout by its number. */
function train(count, edits = {}) {
  const doc = defaultDoc();
  for (let i = 0; i < count; i++) log(doc, day(i), edits[i]);
  return doc;
}

/* A log written by hand, for the figures that do not need the engine to decide anything. */
const entry = (exerciseId, outcome, sets = [{ weight: 100, reps: 10 }], extra = {}) => ({
  exerciseId, prescribed: { sets: sets.length || 1, lo: 8, hi: 12 }, sets, outcome, nextTarget: sets.length ? sets[0].weight : null, ...extra,
});
const session = (n, dayId, entries, minutes = 30) => ({ id: iso(day(n)), dayId, startedAt: iso(day(n)), finishedAt: iso(day(n) + minutes * 60000), entries });
const written = (sessions) => ({ ...defaultDoc(), setupComplete: true, sessions });

describe('Ranges', () => {
  test('a range counts back whole weeks and takes in today', () => {
    assert.equal(A.rangeFrom('4w', '2027-02-01'), '2027-01-05');
    assert.equal(A.rangeFrom('12w', '2027-03-29'), '2027-01-05');
    assert.equal(A.rangeFrom('all', '2027-03-29'), null);
  });

  test('a range that does not exist is read as twelve weeks', () => {
    assert.equal(A.rangeById('fortnight').id, '12w');
    assert.equal(A.rangeFrom(undefined, '2027-03-29'), '2027-01-05');
    assert.deepEqual(A.RANGES.map((range) => range.id), ['4w', '12w', 'all']);
  });
});

describe('One lift over time', () => {
  // Bench press comes round on workouts 1, 5 and 9. The second time every set makes 17 reps, which earns 55 lb.
  const doc = train(9, { 4: reps('bench-press', 17) });
  const series = A.liftSeries(doc, 'bench-press');

  test('one point per session it was done in, with each measure', () => {
    assert.equal(series.length, 3);
    assert.deepEqual(series.map((p) => p.key), [key(0), key(4), key(8)]);
    assert.deepEqual(series.map((p) => p.outcome), ['hold', 'progress', 'hold']);
    assert.deepEqual(series.map((p) => p.top), [45, 45, 55]);
    assert.deepEqual(series.map((p) => p.topReps), [12, 17, 8]);
    assert.deepEqual(series.map((p) => p.reps), [12, 17, 8]);
    assert.deepEqual(series.map((p) => p.totalReps), [24, 34, 24]);
    // Estimated 1RM by Epley: 45 x 12 is 63, 45 x 17 is 70.5, 55 x 8 is 69.67.
    assert.deepEqual(series.map((p) => p.e1rm), [63, 70.5, 69.67]);
    // Volume is weight x reps over the sets: two sets while easing in, three after.
    assert.deepEqual(series.map((p) => p.volume), [1080, 1530, 1320]);
    assert.deepEqual(series.map((p) => p.sets.length), [2, 2, 3]);
  });

  test('where it stands: the latest session, the best, and the move since the first', () => {
    const lift = A.liftSummary(doc, 'bench-press');
    assert.equal(lift.measure, 'e1rm');
    assert.equal(lift.sessions, 3);
    assert.equal(lift.latest.e1rm, 69.67);
    assert.equal(lift.base.e1rm, 63);
    assert.equal(lift.change, 6.67);
    assert.ok(Math.abs(lift.changePct - 6.67 / 63) < 1e-9);
    assert.equal(lift.best.e1rm, 70.5);
    assert.equal(lift.best.key, key(4));
    assert.deepEqual(lift.spark, [63, 70.5, 69.67]);
  });

  test('the move is measured from the first session in the range', () => {
    const lift = A.liftSummary(doc, 'bench-press', key(4));
    assert.equal(lift.sessionsInRange, 2);
    assert.equal(lift.base.key, key(4));
    assert.equal(lift.change, -0.83);
    assert.deepEqual(lift.spark, [70.5, 69.67]);
  });

  test('with one session in the range it is measured from the session before; with none there is no move', () => {
    const one = A.liftSummary(doc, 'bench-press', key(8));
    assert.equal(one.sessionsInRange, 1);
    assert.equal(one.base.key, key(4));
    assert.equal(one.change, -0.83);
    const none = A.liftSummary(doc, 'bench-press', key(9));
    assert.equal(none.sessionsInRange, 0);
    assert.equal(none.change, null);
    assert.equal(none.changePct, null);
    assert.equal(none.latest.key, key(8), 'the latest session is still the latest');
  });

  test('an exercise never logged has no summary and no points', () => {
    assert.equal(A.liftSummary(doc, 'db-curl'), null);
    assert.deepEqual(A.liftSeries(doc, 'db-curl'), []);
    assert.equal(A.personalBests(doc, 'db-curl'), null);
    assert.equal(A.liftSummary(doc, 'not-an-exercise'), null);
  });

  test('a bodyweight exercise is measured in reps', () => {
    const lift = A.liftSummary(doc, 'hanging-knee-raise');
    assert.equal(lift.bodyweight, true);
    assert.equal(lift.measure, 'reps');
    assert.equal(lift.latest.reps, 8);
    assert.equal(A.measureFor('hanging-knee-raise', 'volume'), 'reps');
    assert.equal(A.measureFor('bench-press', 'volume'), 'volume');
    assert.equal(A.measureFor('bench-press', 'top'), 'top');
    assert.equal(A.measureFor('bench-press', 'nonsense'), 'e1rm');
  });
});

describe('How a lift is doing', () => {
  const status = (doc, id = 'bench-press') => { const lift = A.liftSummary(doc, id); return [lift.status, lift.held]; };

  test('one session: new', () => {
    assert.deepEqual(status(train(1)), ['new', 1]);
  });

  test('a step up in the latest session: up', () => {
    assert.deepEqual(status(train(5, { 4: reps('bench-press', 17) })), ['up', 0]);
  });

  test('the session after a step up: steady, building reps at the new weight', () => {
    assert.deepEqual(status(train(9, { 4: reps('bench-press', 17) })), ['steady', 1]);
  });

  test('three sessions in a row without a step up: held', () => {
    assert.deepEqual(status(train(9)), ['held', 3]);
    assert.deepEqual(status(train(5)), ['steady', 2]);
  });

  test('two misses in a row bring the weight down: a step back, not a hold', () => {
    const doc = train(9, { 0: reps('bench-press', 17), 4: reps('bench-press', 5), 8: reps('bench-press', 5) });
    const series = A.liftSeries(doc, 'bench-press');
    assert.deepEqual(series.map((p) => [p.outcome, p.deload]), [['progress', false], ['miss', false], ['miss', true]]);
    assert.deepEqual(status(doc), ['deload', 2]);
  });
});

describe('The best a lift has been', () => {
  const doc = train(9, { 4: reps('bench-press', 17) });

  test('best estimated 1RM, heaviest set in the rep range, most reps, most volume', () => {
    const bests = A.personalBests(doc, 'bench-press');
    assert.deepEqual(bests.e1rm, { value: 70.5, weight: 45, reps: 17, at: iso(day(4)) });
    assert.deepEqual(bests.heaviest, { weight: 55, reps: 8, at: iso(day(8)) });
    assert.deepEqual(bests.reps, { reps: 17, weight: 45, at: iso(day(4)) });
    assert.deepEqual(bests.volume, { value: 1530, at: iso(day(4)) });
    assert.equal(bests.totalReps, null);
  });

  test('a set below the rep range is not the heaviest set', () => {
    const light = written([
      session(0, 'upper-a', [entry('bench-press', 'hold', [{ weight: 100, reps: 10 }])]),
      session(4, 'upper-a', [entry('bench-press', 'miss', [{ weight: 120, reps: 5 }, { weight: 110, reps: 8 }])]),
    ]);
    assert.deepEqual(A.personalBests(light, 'bench-press').heaviest, { weight: 110, reps: 8, at: iso(day(4)) });
  });

  test('a bodyweight exercise has reps only', () => {
    const bests = A.personalBests(doc, 'hanging-knee-raise');
    assert.equal(bests.e1rm, null);
    assert.equal(bests.heaviest, null);
    assert.equal(bests.volume, null);
    assert.equal(bests.reps.reps, 8);
    // Two sets of 8 while easing in: Lower A has only come round twice.
    assert.equal(bests.totalReps.value, 16);
  });
});

describe('The lifts as a list', () => {
  test('in program order, alternates in their slot, and nothing the program has dropped', () => {
    const doc = train(4);
    doc.sessions[0].entries[1].exerciseId = 'cable-crossover'; // as if program.js no longer had it
    const ids = A.loggedExercises(doc);
    assert.equal(ids[0], 'bench-press');
    assert.ok(!ids.includes('cable-crossover'));
    assert.ok(!ids.includes('seated-cable-row'));
    assert.ok(ids.indexOf('back-squat') < ids.indexOf('incline-smith-press'));
    assert.deepEqual(A.liftsOverview(doc).map((lift) => lift.exerciseId), ids);
    assert.deepEqual(ids, S.loggedExercises(doc), 'the same list the session code gives');
  });

  test('an empty log has no lifts', () => {
    assert.deepEqual(A.loggedExercises(defaultDoc()), []);
    assert.deepEqual(A.liftsOverview(defaultDoc()), []);
  });
});

describe('Workouts of one day', () => {
  test('one point per session of that day: its volume, sets and length', () => {
    const doc = train(9);
    const upperA = A.dayVolumeSeries(doc, 'upper-a');
    assert.deepEqual(upperA.map((p) => p.key), [key(0), key(4), key(8)]);
    const sessions = doc.sessions.filter((s) => s.dayId === 'upper-a');
    assert.deepEqual(upperA.map((p) => p.volume), sessions.map((s) => E.sessionVolume(s)));
    // Two sets of each exercise while easing in (12 in all), the full 16 the third time.
    assert.deepEqual(upperA.map((p) => p.sets), [12, 12, 16]);
    // A set a minute, and a minute more to finish.
    assert.deepEqual(upperA.map((p) => p.minutes), [13, 13, 17]);
    assert.deepEqual(A.dayVolumeSeries(doc, 'not-a-day'), []);
  });

  test('the day shown first is that of the latest workout, where the program still has it', () => {
    const doc = train(6);
    assert.equal(A.latestDayId(doc), 'lower-a');
    // A backup from another version of the program: its latest days are not ones this program has.
    doc.sessions[5].dayId = 'push-day';
    assert.equal(A.latestDayId(doc), 'upper-a');
    for (const s of doc.sessions) s.dayId = 'push-day';
    assert.equal(A.latestDayId(doc), 'upper-a', 'with none it has, the first day of the program');
    assert.equal(A.latestDayId(defaultDoc()), 'upper-a');
    assert.deepEqual(A.dayVolumeSeries(doc, A.latestDayId(doc)), []);
  });

  test('a workout left open for hours is not counted as hours of training', () => {
    const doc = defaultDoc();
    log(doc, day(0), null, 600);
    assert.equal(A.dayVolumeSeries(doc, 'upper-a')[0].minutes, 240);
    assert.equal(A.weeklyTotals(doc, key(0), 1)[0].minutes, 240);
  });
});

describe('Weeks', () => {
  // Nine workouts on nine days running: seven in the first week, two in the second.
  const doc = train(9);
  const today = key(8);

  test('sessions, sets and minutes for each of the last twelve weeks, the week in progress last', () => {
    const weeks = A.weeklyTotals(doc, today, 12);
    assert.equal(weeks.length, 12);
    assert.deepEqual(weeks.map((w) => w.current), [...new Array(11).fill(false), true]);
    assert.deepEqual(weeks.slice(-2).map((w) => w.start), [key(0), key(7)]);
    assert.deepEqual(weeks.slice(-2).map((w) => w.sessions), [7, 2]);
    assert.deepEqual(weeks.slice(0, 10).map((w) => w.sessions), new Array(10).fill(0));
    const setsOf = (sessions) => sessions.reduce((n, s) => n + s.entries.reduce((m, e) => m + e.sets.length, 0), 0);
    assert.deepEqual(weeks.slice(-2).map((w) => w.sets), [setsOf(doc.sessions.slice(0, 7)), setsOf(doc.sessions.slice(7))]);
    // Each workout takes a minute a set and a minute to finish.
    assert.deepEqual(weeks.slice(-2).map((w) => w.minutes), [setsOf(doc.sessions.slice(0, 7)) + 7, setsOf(doc.sessions.slice(7)) + 2]);
  });

  test('this week so far, with the records that fall in it', () => {
    const records = [{ at: iso(day(7)) }, { at: iso(day(8)) }, { at: iso(day(3)) }];
    const now = A.thisWeek(doc, today, records);
    assert.equal(now.start, key(7));
    assert.equal(now.sessions, 2);
    assert.equal(now.sets, A.weeklyTotals(doc, today, 1)[0].sets);
    assert.equal(now.records, 2);
    assert.equal(A.thisWeek(defaultDoc(), today).sessions, 0);
  });
});

describe('Consistency', () => {
  /* Sessions on the days given, counted from the first Monday. Which workout it is does not matter here. */
  const on = (days) => written(days.map((n) => session(n, 'upper-a', [entry('bench-press', 'hold')])));
  const fullWeek = (w) => [0, 1, 3, 4].map((d) => w * 7 + d);

  test('two full weeks, a short one, and one session this week', () => {
    const doc = on([...fullWeek(0), ...fullWeek(1), 14, 15, 21]);
    const habit = A.consistency(doc, key(22));
    assert.equal(habit.streak, 0);
    assert.equal(habit.longest, 2);
    assert.equal(habit.weeks, 3);
    assert.equal(habit.kept, 10);
    assert.equal(habit.planned, 12);
    assert.ok(Math.abs(habit.perWeek - 10 / 3) < 1e-9);
  });

  test('the week in progress counts once it has met the target, and never breaks a run before it is over', () => {
    const building = on([...fullWeek(0), ...fullWeek(1), 14]);
    assert.equal(A.consistency(building, key(15)).streak, 2);
    assert.equal(A.consistency(building, key(15)).longest, 2);
    const met = on([...fullWeek(0), ...fullWeek(1), ...fullWeek(2)]);
    assert.equal(A.consistency(met, key(18)).streak, 3);
    assert.equal(A.consistency(met, key(18)).longest, 3);
    // Whole weeks behind us: two, both kept in full. The week in progress is not among them.
    assert.deepEqual([A.consistency(met, key(18)).weeks, A.consistency(met, key(18)).kept, A.consistency(met, key(18)).planned], [2, 8, 8]);
  });

  test('a fifth session in a week counts toward sessions a week, not toward sessions kept', () => {
    const doc = on([0, 1, 2, 3, 4, 7]);
    const habit = A.consistency(doc, key(8));
    assert.equal(habit.weeks, 1);
    assert.equal(habit.kept, 4);
    assert.equal(habit.planned, 4);
    assert.equal(habit.perWeek, 5);
  });

  test('a long gap ends a run, and the longest run is remembered', () => {
    const doc = on([...fullWeek(0), ...fullWeek(1), ...fullWeek(2), ...fullWeek(6)]);
    const habit = A.consistency(doc, key(6 * 7 + 5));
    assert.equal(habit.streak, 1);
    assert.equal(habit.longest, 3);
  });

  test('no more than twelve whole weeks are looked back on', () => {
    const days = [];
    for (let w = 0; w < 20; w++) days.push(...fullWeek(w));
    const habit = A.consistency(on(days), key(20 * 7));
    assert.equal(habit.weeks, 12);
    assert.equal(habit.planned, 48);
    assert.equal(habit.kept, 48);
    assert.equal(habit.longest, 20);
  });

  test('a first week begun part-way through is not counted as a week planned in full', () => {
    // The first workouts are on a Friday and a Saturday.
    const started = on([4, 5]);
    const monday = A.consistency(started, key(7));
    assert.deepEqual([monday.weeks, monday.kept, monday.planned, monday.perWeek], [0, null, null, null]);
    assert.ok(!A.highlights(started, key(7), []).some((item) => item.kind === 'habit'));
    // Three full weeks later, those three weeks are what is counted: 12 of 12, not 14 of 16.
    const later = on([4, 5, ...fullWeek(1), ...fullWeek(2), ...fullWeek(3)]);
    const then = A.consistency(later, key(28));
    assert.deepEqual([then.weeks, then.kept, then.planned], [3, 12, 12]);
    assert.deepEqual(A.highlights(later, key(28), []).find((item) => item.kind === 'habit'), { kind: 'habit', kept: 12, planned: 12, weeks: 3 });
    // Begun on its Monday, the first week counts like any other.
    assert.deepEqual([A.consistency(on([0, 1]), key(7)).weeks, A.consistency(on([0, 1]), key(7)).kept, A.consistency(on([0, 1]), key(7)).planned], [1, 2, 4]);
  });

  test('the first week of all, and an empty log', () => {
    const first = A.consistency(on([0]), key(1));
    assert.deepEqual([first.weeks, first.kept, first.planned, first.perWeek], [0, null, null, null]);
    assert.deepEqual(A.consistency(defaultDoc(), key(0)), { streak: 0, longest: 0, weeks: 0, kept: null, planned: null, perWeek: null });
  });
});

describe('How exercises ended', () => {
  const doc = written([
    session(0, 'upper-a', [entry('bench-press', 'hold'), entry('seated-cable-row', 'hold')]),
    session(4, 'upper-a', [entry('bench-press', 'progress'), entry('seated-cable-row', 'miss')]),
    session(8, 'upper-a', [entry('pull-up', 'top'), entry('bench-press', 'skipped', []), entry('seated-cable-row', 'hold')]),
  ]);

  test('steps up, holds and misses; first sessions and exercises left out are not counted', () => {
    assert.deepEqual(A.outcomeMix(doc), { progress: 1, hold: 1, miss: 1, total: 3 });
  });

  test('within a range, an exercise first done before it still counts', () => {
    assert.deepEqual(A.outcomeMix(doc, key(8)), { progress: 0, hold: 1, miss: 0, total: 1 });
    assert.deepEqual(A.outcomeMix(doc, key(9)), { progress: 0, hold: 0, miss: 0, total: 0 });
  });

  test('reaching the top of the range on a bodyweight exercise is a step up', () => {
    const more = written([...doc.sessions, session(12, 'upper-a', [entry('pull-up', 'top')])]);
    assert.equal(A.outcomeMix(more).progress, 2);
  });

  test('an empty log', () => {
    assert.deepEqual(A.outcomeMix(defaultDoc()), { progress: 0, hold: 0, miss: 0, total: 0 });
  });
});

describe('Highlights', () => {
  const row = (weight, outcome, extra) => entry('seated-cable-row', outcome, [{ weight, reps: 10 }], extra);
  const bench = (weight, outcome) => entry('bench-press', outcome, [{ weight, reps: 10 }]);
  // Five weeks: bench press climbs, the row stays where it is.
  const doc = written([
    session(0, 'upper-a', [bench(100, 'hold'), row(60, 'hold')]),
    session(1, 'lower-a', []),
    session(3, 'upper-b', []),
    session(4, 'lower-b', []),
    session(7, 'upper-a', [bench(100, 'progress'), row(60, 'hold')]),
    session(8, 'lower-a', []),
    session(14, 'upper-a', [bench(105, 'progress'), row(60, 'hold')]),
    session(21, 'upper-a', [bench(110, 'hold'), row(60, 'hold', { repGoal: 13 })]),
    session(28, 'upper-a', [bench(110, 'hold'), row(60, 'hold', { repGoal: 13 })]),
  ]);
  const today = key(29);
  const records = [{ at: iso(day(28)) }, { at: iso(day(14)) }, { at: iso(day(-30)) }];

  test('the lift that has gained most in four weeks, the one held longest, recent records, and the habit', () => {
    const items = A.highlights(doc, today, records);
    assert.deepEqual(items.map((item) => item.kind), ['up', 'held', 'records', 'habit']);

    const [up, held, recent, habit] = items;
    // Four weeks back from day 29 starts on day 2: the sessions on days 7, 14, 21 and 28.
    assert.equal(up.exerciseId, 'bench-press');
    assert.equal(up.from, E.estimate1RM(100, 10));
    assert.equal(up.to, E.estimate1RM(110, 10));
    // 133.33 to 146.67, as the estimates are rounded: a tenth more.
    assert.ok(Math.abs(up.changePct - 0.1) < 0.001);

    assert.deepEqual(held, { kind: 'held', exerciseId: 'seated-cable-row', sessions: 5, weight: 60, way: 'reps', repGoal: 13 });
    assert.deepEqual(recent, { kind: 'records', count: 2 });
    // The four whole weeks behind us held 4, 2, 1 and 1 sessions of the 4 planned in each.
    assert.deepEqual(habit, { kind: 'habit', kept: 8, planned: 16, weeks: 4 });
  });

  test('a lift held because the next weight is out of reach is not promised a step up for reps', () => {
    const stuck = (extra) => written([0, 7, 14].map((n) => session(n, 'upper-a', [row(20, 'hold', { repGoal: 30, ...extra })])));
    const held = (doc) => A.highlights(doc, key(15), []).find((item) => item.kind === 'held');
    assert.deepEqual([held(stuck({ stepTooLarge: true })).way, held(stuck({ stepTooLarge: true })).repGoal], ['step', null]);
    assert.deepEqual([held(stuck({ atMax: true })).way, held(stuck({ atMax: true })).repGoal], ['max', null]);
    assert.deepEqual([held(stuck({})).way, held(stuck({})).repGoal], ['reps', 30]);
  });

  test('the engine\u2019s own log says so too: a cable lift with no small plates is held by the size of the step', () => {
    const doc = defaultDoc();
    doc.settings.cable.hornPlates = [];
    // Workouts on nine days running: the cable row comes round three times, at 10 lb, where the next pin is 20 lb.
    for (let i = 0; i < 9; i++) log(doc, day(i));
    const lift = A.liftSummary(doc, 'seated-cable-row');
    assert.deepEqual([lift.status, lift.held, lift.latest.stepTooLarge, lift.latest.atMax], ['held', 3, true, false]);
    const item = A.highlights(doc, key(9), []).find((entry) => entry.kind === 'held' && entry.exerciseId === 'seated-cable-row');
    if (item) assert.deepEqual([item.way, item.repGoal], ['step', null]);
  });

  test('a lift with weight on it is named before a bodyweight exercise, whose reps are a different measure', () => {
    const knees = (reps, outcome) => entry('hanging-knee-raise', outcome, [{ weight: 0, reps }]);
    const both = written([
      session(7, 'lower-a', [entry('back-squat', 'hold', [{ weight: 185, reps: 10 }]), knees(8, 'hold')]),
      session(14, 'lower-a', [entry('back-squat', 'progress', [{ weight: 200, reps: 10 }]), knees(10, 'hold')]),
    ]);
    // The squat is up 8%, the knee raise 25% in reps. The squat is the one named.
    const [up] = A.highlights(both, key(15), []);
    assert.equal(up.kind, 'up');
    assert.equal(up.exerciseId, 'back-squat');
    // With no weighted lift on the move, the bodyweight exercise is named, in reps.
    const onlyKnees = written([session(7, 'lower-a', [knees(8, 'hold')]), session(14, 'lower-a', [knees(10, 'hold')])]);
    const [reps] = A.highlights(onlyKnees, key(15), []);
    assert.deepEqual([reps.exerciseId, reps.bodyweight, reps.from, reps.to], ['hanging-knee-raise', true, 8, 10]);
  });

  test('a move of less than one per cent is no move', () => {
    // 100 x 10 is 133.33 and 100 x 10 with a rounding of weight to 100.25 is 133.67: a quarter of a per cent.
    const flat = written([
      session(7, 'upper-a', [entry('bench-press', 'hold', [{ weight: 100, reps: 10 }])]),
      session(14, 'upper-a', [entry('bench-press', 'hold', [{ weight: 100.25, reps: 10 }])]),
    ]);
    const lift = A.liftSummary(flat, 'bench-press', key(0));
    assert.ok(lift.change > 0 && lift.changePct < 0.005);
    assert.ok(!A.highlights(flat, key(15), []).some((item) => item.kind === 'up'));
  });

  test('a bodyweight exercise is never said to be held, in the highlights or in the list', () => {
    const knees = written([0, 7, 14, 21].map((n) => session(n, 'lower-a', [entry('hanging-knee-raise', 'hold', [{ weight: 0, reps: 8 }])])));
    assert.ok(!A.highlights(knees, key(22), []).some((item) => item.kind === 'held'));
    const lift = A.liftSummary(knees, 'hanging-knee-raise');
    assert.deepEqual([lift.status, lift.held], ['steady', 4]);
  });

  test('a lift not trained in the last four weeks is not named as held', () => {
    const old = [0, 7, 14, 21].map((n) => session(n, 'upper-a', [bench(135, 'hold')]));
    const since = [60, 67, 74, 81].map((n) => session(n, 'upper-a', [entry('smith-bench-press', 'progress', [{ weight: 100 + n, reps: 10 }])]));
    const doc = written([...old, ...since]);
    assert.equal(A.liftSummary(doc, 'bench-press').status, 'held', 'it is still shown as held in the list of lifts');
    assert.ok(!A.highlights(doc, key(82), []).some((item) => item.kind === 'held'));
    // While it was being trained, it was.
    assert.equal(A.highlights(written(old), key(22), []).find((item) => item.kind === 'held').exerciseId, 'bench-press');
  });

  test('held at a weight counts only the sessions at that weight: after a step back it starts again', () => {
    const doc = written([
      session(0, 'upper-a', [bench(95, 'progress')]),
      session(7, 'upper-a', [bench(95, 'miss')]),
      session(14, 'upper-a', [bench(95, 'miss', { deload: true })]),
      session(21, 'upper-a', [entry('bench-press', 'hold', [{ weight: 85, reps: 10 }])]),
      session(28, 'upper-a', [entry('bench-press', 'hold', [{ weight: 85, reps: 10 }])]),
      session(35, 'upper-a', [entry('bench-press', 'hold', [{ weight: 85, reps: 10 }])]),
    ]);
    const lift = A.liftSummary(doc, 'bench-press');
    assert.deepEqual([lift.status, lift.held, lift.heldAt], ['held', 5, 3]);
    const held = A.highlights(doc, key(36), []).find((item) => item.kind === 'held');
    assert.deepEqual([held.sessions, held.weight], [3, 85]);
    // Two sessions at the new weight are not yet worth a line, however long it is since the last step up.
    const sooner = written(doc.sessions.slice(0, 5));
    assert.deepEqual([A.liftSummary(sooner, 'bench-press').held, A.liftSummary(sooner, 'bench-press').heldAt], [4, 2]);
    assert.ok(!A.highlights(sooner, key(29), []).some((item) => item.kind === 'held'));
  });

  test('the lift named as up is not named as held as well', () => {
    // Bench press holds its weight for four sessions while its reps, and so its estimate, climb.
    const doc = written([0, 7, 14, 21].map((n, i) => session(n, 'upper-a', [entry('bench-press', 'hold', [{ weight: 100, reps: 8 + i }])])));
    const kinds = A.highlights(doc, key(22), []).map((item) => item.kind);
    assert.deepEqual(kinds, ['up', 'habit']);
  });

  test('nothing is made up: no move without two sessions, no habit without a whole week, nothing from an empty log', () => {
    assert.deepEqual(A.highlights(defaultDoc(), today, records), []);
    const young = written([session(28, 'upper-a', [bench(100, 'hold')])]);
    assert.deepEqual(A.highlights(young, today, []), []);
    assert.deepEqual(A.highlights(young, today, records).map((item) => item.kind), ['records']);
  });

  test('a lift that fell is not a highlight, and a hold of two sessions is not worth a line', () => {
    const falling = written([
      session(7, 'upper-a', [bench(110, 'progress'), row(60, 'progress')]),
      session(14, 'upper-a', [bench(100, 'miss'), row(65, 'hold')]),
      session(21, 'upper-a', [bench(100, 'hold'), row(65, 'hold')]),
    ]);
    assert.deepEqual(A.highlights(falling, key(22), []).map((item) => item.kind), ['up', 'habit']);
    assert.equal(A.highlights(falling, key(22), [])[0].exerciseId, 'seated-cable-row');
  });
});
