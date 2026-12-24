// Unit tests for the calculation engine. Every row and value in section 9 of
// the brief is checked here, plus ease-in, week boundaries and streaks.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../engine.js';

// The setup the brief's worked examples use.
const base = {
  barWeight: 45,
  smithBarWeight: 48,
  platePairs: { 45: 1, 25: 1, 15: 1, 10: 1, 5: 1 },
  dumbbells: [],
  cable: { step: 10, max: 220, hornPlates: [] },
};
const horn = { ...base, cable: { step: 10, max: 220, hornPlates: [5] } };
const fine = { ...base, platePairs: { ...base.platePairs, 2.5: 1 } };

const range = (from, to, step) => {
  const out = [];
  for (let w = from; w <= to; w += step) out.push(w);
  return out;
};
const sets = (weight, ...reps) => reps.map((r) => ({ weight, reps: r }));

const BENCH = { loadType: 'barbell', lowerBody: false, prescribed: { sets: 3, lo: 8, hi: 12 } };
const SQUAT = { loadType: 'barbell', lowerBody: true, prescribed: { sets: 3, lo: 8, hi: 12 } };
const SMITH_PRESS = { loadType: 'smith', lowerBody: false, prescribed: { sets: 3, lo: 8, hi: 12 } };
const CABLE = { loadType: 'cable', lowerBody: false, prescribed: { sets: 2, lo: 10, hi: 15 } };

describe('Rule 1: loadable weights', () => {
  test('barbell is 45 to 245 lb in 10 lb steps', () => {
    assert.deepEqual([...E.loadableWeights('barbell', base)], range(45, 245, 10));
  });
  test('Smith is 48 to 248 lb in 10 lb steps', () => {
    assert.deepEqual([...E.loadableWeights('smith', base)], range(48, 248, 10));
  });
  test('a pair of 2.5 lb plates halves the barbell step', () => {
    assert.deepEqual([...E.loadableWeights('barbell', fine)], range(45, 250, 5));
  });
  test('cable is pin positions in stack steps up to the maximum', () => {
    assert.deepEqual([...E.loadableWeights('cable', base)], range(10, 220, 10));
  });
  test('a horn plate adds the weights in between', () => {
    assert.deepEqual([...E.loadableWeights('cable', horn)], range(10, 225, 5));
  });
  test('two horn sizes combine', () => {
    const s = { ...base, cable: { step: 10, max: 30, hornPlates: [2.5, 5] } };
    assert.deepEqual([...E.loadableWeights('cable', s)], range(10, 37.5, 2.5));
  });
  test('landmine is any combination of single plates', () => {
    assert.deepEqual([...E.loadableWeights('landmine', base)], range(0, 200, 5));
  });
  test('dumbbells are the weights owned, sorted, without repeats', () => {
    assert.deepEqual([...E.loadableWeights('dumbbell', base)], []);
    assert.deepEqual([...E.loadableWeights('dumbbell', { ...base, dumbbells: [25, 10, 15, 10] })], [10, 15, 25]);
  });
  test('bodyweight has no loads', () => {
    assert.deepEqual([...E.loadableWeights('bodyweight', base)], []);
  });
  test('more pairs of a plate extend the range', () => {
    const s = { ...base, platePairs: { 45: 2 } };
    assert.deepEqual([...E.loadableWeights('barbell', s)], [45, 135, 225]);
  });
});

describe('Rule 1: helpers', () => {
  const bar = E.loadableWeights('barbell', base);
  test('nearest to 100 is 95, because ties go down', () => assert.equal(E.nearestLoadable(bar, 100), 95));
  test('nearest to 101.25 is 105', () => assert.equal(E.nearestLoadable(bar, 101.25), 105));
  test('heaviest at or below 85.5 is 85', () => assert.equal(E.heaviestAtOrBelow(bar, 85.5), 85));
  test('lightest at or above', () => {
    assert.equal(E.lightestAtOrAbove(bar, 100), 105);
    assert.equal(E.lightestAtOrAbove(bar, 105), 105);
    assert.equal(E.lightestAtOrAbove(bar, 246), null);
  });
  test('next above and below', () => {
    assert.equal(E.nextAbove(bar, 95), 105);
    assert.equal(E.nextBelow(bar, 95), 85);
    assert.equal(E.nextBelow(bar, 45), null);
    assert.equal(E.nextAbove(bar, 245), null);
  });
  test('nothing below the bar', () => assert.equal(E.heaviestAtOrBelow(bar, 40), null));
});

describe('Rule 1: plate breakdown per side, fewest plates', () => {
  const perSide = (type, w, s = base) => E.plateBreakdown(type, w, s)?.perSide;
  test('95 is 25', () => assert.deepEqual(perSide('barbell', 95), [25]));
  test('105 is 25 + 5', () => assert.deepEqual(perSide('barbell', 105), [25, 5]));
  test('125 is 25 + 15', () => assert.deepEqual(perSide('barbell', 125), [25, 15]));
  test('135 is 45', () => assert.deepEqual(perSide('barbell', 135), [45]));
  test('185 is 45 + 25', () => assert.deepEqual(perSide('barbell', 185), [45, 25]));
  test('245 is 45 + 25 + 15 + 10 + 5', () => assert.deepEqual(perSide('barbell', 245), [45, 25, 15, 10, 5]));
  test('Smith 98 is 25', () => assert.deepEqual(perSide('smith', 98), [25]));
  test('the bar alone needs no plates', () => assert.deepEqual(perSide('barbell', 45), []));
  test('a weight that cannot be loaded has no breakdown', () => assert.equal(E.plateBreakdown('barbell', 100, base), null));
  test('cable 45 is pin 40 plus 5 on the horn', () => {
    assert.deepEqual(E.plateBreakdown('cable', 45, horn), { kind: 'cable', pin: 40, horn: [5] });
    assert.deepEqual(E.plateBreakdown('cable', 40, horn), { kind: 'cable', pin: 40, horn: [] });
    assert.equal(E.plateBreakdown('cable', 45, base), null);
  });
  test('cable above the stack maximum uses the top pin', () => {
    assert.deepEqual(E.plateBreakdown('cable', 225, horn), { kind: 'cable', pin: 220, horn: [5] });
  });
  test('landmine uses single plates', () => {
    assert.deepEqual(E.plateBreakdown('landmine', 50, base), { kind: 'landmine', plates: [45, 5] });
    assert.deepEqual(E.plateBreakdown('landmine', 90, base), { kind: 'landmine', plates: [45, 45] });
  });
});

describe('Rules 3 to 5: the worked examples', () => {
  const rows = [
    { n: 1, lift: BENCH, s: base, logged: sets(95, 12, 12, 12), goal: 12, outcome: 'progress', next: 105 },
    { n: 2, lift: BENCH, s: base, logged: sets(95, 12, 11, 9), goal: 12, outcome: 'hold', next: 95 },
    { n: 3, lift: BENCH, s: base, logged: sets(85, 12, 12, 12), goal: 13, outcome: 'hold', next: 85 },
    { n: 4, lift: BENCH, s: base, logged: sets(85, 13, 13, 13), goal: 13, outcome: 'progress', next: 95 },
    { n: 5, lift: BENCH, s: base, logged: sets(65, 12, 12, 12), goal: 14, outcome: 'hold', next: 65 },
    { n: 6, lift: BENCH, s: base, logged: sets(65, 14, 14, 14), goal: 14, outcome: 'progress', next: 75 },
    { n: 7, lift: BENCH, s: base, logged: sets(95, 8, 7, 6), goal: 12, outcome: 'miss', next: 95, missesAfter: 1 },
    { n: 8, lift: BENCH, s: base, logged: sets(95, 8, 7, 7), goal: 12, outcome: 'miss', next: 85, missesBefore: 1, deload: true },
    { n: 9, lift: BENCH, s: base, logged: [...sets(45, 12), ...sets(65, 12), ...sets(85, 10)], goal: 13, outcome: 'hold', next: 85 },
    { n: 10, lift: SQUAT, s: base, logged: sets(145, 12, 12, 12), goal: 12, outcome: 'progress', next: 155 },
    { n: 11, lift: SQUAT, s: base, logged: sets(155, 12, 12, 12), goal: 12, outcome: 'progress', next: 165 },
    { n: 12, lift: SMITH_PRESS, s: base, logged: sets(58, 12, 12, 12), goal: 15, outcome: 'hold', next: 58 },
    { n: 13, lift: SMITH_PRESS, s: base, logged: sets(58, 15, 15, 15), goal: 15, outcome: 'progress', next: 68 },
    { n: 14, lift: CABLE, s: horn, logged: sets(40, 15, 15), goal: 15, outcome: 'progress', next: 45 },
    { n: 15, lift: CABLE, s: base, logged: sets(40, 15, 15), goal: 20, outcome: 'hold', next: 40 },
    { n: 16, lift: CABLE, s: horn, logged: sets(30, 15, 15), goal: 17, outcome: 'hold', next: 30 },
    { n: 17, lift: CABLE, s: base, logged: sets(20, 15, 15), goal: 30, outcome: 'hold', next: 20, stepTooLarge: true },
    { n: 18, lift: CABLE, s: horn, logged: sets(50, 9, 8), goal: 15, outcome: 'miss', next: 45, missesBefore: 1, deload: true },
    { n: 19, lift: BENCH, s: fine, logged: sets(65, 12, 12, 12), goal: 12, outcome: 'progress', next: 70 },
  ];
  for (const row of rows) {
    test(`example ${row.n}`, () => {
      const result = E.evaluateExercise({
        ...row.lift,
        sets: row.logged,
        record: { target: null, misses: row.missesBefore ?? 0 },
        settings: row.s,
      });
      assert.equal(result.repGoal, row.goal, 'rep goal');
      assert.equal(result.outcome, row.outcome, 'outcome');
      assert.equal(result.nextTarget, row.next, 'next target');
      assert.equal(result.deload, Boolean(row.deload), 'deload');
      assert.equal(result.stepTooLarge, Boolean(row.stepTooLarge), 'step too large');
      assert.equal(result.misses, row.missesAfter ?? 0, 'miss count');
    });
  }
  test('example 9 takes W as the heaviest weight and R as the reps at it', () => {
    const result = E.evaluateExercise({
      ...BENCH, sets: [...sets(45, 12), ...sets(65, 12), ...sets(85, 10)], record: null, settings: base,
    });
    assert.equal(result.W, 85);
    assert.deepEqual(result.R, [10]);
  });
});

describe('Rule 4: next step', () => {
  test('lower-body barbell and Smith lifts step by 10 lb from 150 lb', () => {
    assert.equal(E.minIncrease('barbell', true, 145, base), 5);
    assert.equal(E.minIncrease('barbell', true, 150, base), 10);
    assert.equal(E.minIncrease('smith', true, 158, base), 10);
    assert.equal(E.minIncrease('barbell', false, 200, base), 5);
    assert.equal(E.minIncrease('landmine', true, 200, base), 5);
  });
  test('with 2.5 lb plates a 150 lb squat still moves 10 lb', () => {
    assert.equal(E.nextStep({ loadType: 'barbell', lowerBody: true, lo: 8, hi: 12, weight: 150, settings: fine }).W2, 160);
    assert.equal(E.nextStep({ loadType: 'barbell', lowerBody: true, lo: 8, hi: 12, weight: 145, settings: fine }).W2, 150);
  });
  test('increments can be changed in settings', () => {
    const s = { ...fine, increments: { standard: 10, heavyLower: 20, heavyLowerFrom: 150 } };
    assert.equal(E.nextStep({ loadType: 'barbell', lo: 8, hi: 12, weight: 65, settings: s }).W2, 75);
  });
  test('cable and dumbbell lifts take the next loadable weight', () => {
    assert.equal(E.nextStep({ loadType: 'cable', lo: 10, hi: 15, weight: 40, settings: base }).W2, 50);
    const s = { ...base, dumbbells: [10, 15, 20, 30] };
    assert.equal(E.nextStep({ loadType: 'dumbbell', lo: 8, hi: 12, weight: 20, settings: s }).W2, 30);
  });
  test('the rep goal is never below the top of the range', () => {
    assert.equal(E.repGoalFor(200, 205, 8, 12), 12);
  });
  test('exact cases stay exact', () => {
    assert.equal(E.repGoalFor(95, 105, 8, 12), 12);
    assert.equal(E.repGoalFor(40, 45, 10, 15), 15);
    assert.equal(E.repGoalFor(20, 30, 10, 15), 30);
  });
  test('a weight typed in between loadable weights still finds the next step', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: sets(100, 12, 12, 12), record: null, settings: base });
    assert.equal(result.outcome, 'progress');
    assert.equal(result.nextTarget, 105);
  });
  test('nothing heavier is loadable: hold and say so', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: sets(245, 12, 12, 12), record: null, settings: base });
    assert.equal(result.outcome, 'hold');
    assert.equal(result.atMax, true);
    assert.equal(result.nextTarget, 245);
  });
  test('a step that is too large never advances, whatever the reps', () => {
    const result = E.evaluateExercise({ ...CABLE, sets: sets(20, 30, 30), record: null, settings: base });
    assert.equal(result.outcome, 'hold');
    assert.equal(result.stepTooLarge, true);
  });
  test('a landmine lift with no plates aims for the top of the range', () => {
    const result = E.evaluateExercise({
      loadType: 'landmine', prescribed: { sets: 3, lo: 8, hi: 12 }, sets: sets(0, 12, 12, 12), record: null, settings: base,
    });
    assert.equal(result.repGoal, 12);
    assert.equal(result.outcome, 'progress');
    assert.equal(result.nextTarget, 5);
  });
});

describe('Rule 5: outcomes', () => {
  test('progress needs at least n sets at the top weight', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: sets(95, 12, 12), record: null, settings: base });
    assert.equal(result.outcome, 'hold');
  });
  test('extra sets must also reach the rep goal', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: sets(95, 12, 12, 12, 9), record: null, settings: base });
    assert.equal(result.outcome, 'hold');
  });
  test('no completed sets is skipped and leaves the record alone', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: [], record: { target: 95, misses: 1 }, settings: base });
    assert.equal(result.outcome, 'skipped');
    assert.equal(result.nextTarget, 95);
    assert.equal(result.misses, 1);
  });
  test('progress and hold clear the miss count', () => {
    const hold = E.evaluateExercise({ ...BENCH, sets: sets(95, 12, 11, 9), record: { target: 95, misses: 1 }, settings: base });
    assert.equal(hold.misses, 0);
    const up = E.evaluateExercise({ ...BENCH, sets: sets(95, 12, 12, 12), record: { target: 95, misses: 1 }, settings: base });
    assert.equal(up.misses, 0);
  });
  test('a deload cannot go below the lightest loadable weight', () => {
    const result = E.evaluateExercise({ ...BENCH, sets: sets(45, 5, 5, 5), record: { target: 45, misses: 1 }, settings: base });
    assert.equal(result.deload, true);
    assert.equal(result.nextTarget, 45);
  });
});

describe('Rule 7: bodyweight', () => {
  const lift = { loadType: 'bodyweight', prescribed: { sets: 3, lo: 8, hi: 15 } };
  const reps = (...r) => r.map((n) => ({ weight: 0, reps: n }));
  test('every set at the top marks top of range', () => {
    const result = E.evaluateExercise({ ...lift, sets: reps(15, 15, 16), record: null, settings: base });
    assert.equal(result.outcome, 'top');
    assert.equal(result.topOfRange, true);
    assert.equal(result.nextTarget, null);
  });
  test('anything less holds', () => {
    assert.equal(E.evaluateExercise({ ...lift, sets: reps(15, 15, 12), record: null, settings: base }).outcome, 'hold');
    assert.equal(E.evaluateExercise({ ...lift, sets: reps(15, 15), record: null, settings: base }).outcome, 'hold');
  });
});

describe('Rule 8: ease-in', () => {
  test('three sets become two for the first two completions of a day', () => {
    assert.equal(E.setsForToday(3, 0, true), 2);
    assert.equal(E.setsForToday(3, 1, true), 2);
    assert.equal(E.setsForToday(3, 2, true), 3);
  });
  test('two-set exercises are unchanged', () => assert.equal(E.setsForToday(2, 0, true), 2));
  test('it can be switched off', () => assert.equal(E.setsForToday(3, 0, false), 3));
});

describe('Rule 9: warm-up sets', () => {
  const warm = (target, type = 'barbell') => E.warmupSets({ loadType: type, target, settings: base }).map((s) => `${s.weight}x${s.reps}`);
  test('target 45: none', () => assert.deepEqual(warm(45), []));
  test('target 75: 45 x 10', () => assert.deepEqual(warm(75), ['45x10']));
  test('target 95: 45 x 10 then 75 x 3', () => assert.deepEqual(warm(95), ['45x10', '75x3']));
  test('target 135: 45 x 10, 65 x 5, 105 x 3', () => assert.deepEqual(warm(135), ['45x10', '65x5', '105x3']));
  test('target 185: 45 x 10, 95 x 5, 135 x 3', () => assert.deepEqual(warm(185), ['45x10', '95x5', '135x3']));
  test('Smith lifts use the 48 lb bar', () => {
    assert.deepEqual(warm(48, 'smith'), []);
    assert.deepEqual(warm(78, 'smith'), ['48x10']);
    assert.deepEqual(warm(138, 'smith'), ['48x10', '68x5', '108x3']);
  });
  test('no target yet: none', () => assert.deepEqual(warm(null), []));
});

describe('Rule 10: estimated 1RM', () => {
  test('105 x 10 is 140', () => assert.equal(E.estimate1RM(105, 10), 140));
  test('95 x 12 is 133', () => assert.equal(E.estimate1RM(95, 12), 133));
  test('135 x 1 is 135', () => assert.equal(E.estimate1RM(135, 1), 135));
  test('the session value is the best set', () => {
    assert.equal(E.bestEstimate1RM([...sets(95, 12, 10), ...sets(105, 10)]), 140);
  });
  test('a set with no reps has no estimate', () => assert.equal(E.estimate1RM(95, 0), 0));
});

describe('Rule 11: records', () => {
  const history = sets(95, 10, 9, 8);
  test('the first session is the baseline', () => {
    assert.deepEqual(E.sessionRecords({ lo: 8, sets: sets(95, 12, 12, 12), history: [] }), []);
  });
  test('more reps at the same weight', () => {
    const recs = E.sessionRecords({ lo: 8, sets: sets(95, 12, 11, 9), history });
    assert.deepEqual(recs.map((r) => r.type), ['e1rm', 'reps']);
    assert.deepEqual(recs[1], { type: 'reps', weight: 95, reps: 12 });
    assert.equal(recs[0].value, 133);
  });
  test('a heavier weight for at least lo reps', () => {
    const recs = E.sessionRecords({ lo: 8, sets: sets(105, 8, 8, 8), history });
    assert.ok(recs.some((r) => r.type === 'weight' && r.weight === 105 && r.reps === 8));
  });
  test('a heavier weight below lo reps is not a weight record', () => {
    const recs = E.sessionRecords({ lo: 8, sets: sets(115, 3), history });
    assert.ok(!recs.some((r) => r.type === 'weight'));
  });
  test('nothing new, no records', () => {
    assert.deepEqual(E.sessionRecords({ lo: 8, sets: sets(95, 10, 9, 8), history }), []);
  });
  test('bodyweight counts the most reps in a set', () => {
    const recs = E.sessionRecords({ lo: 8, bodyweight: true, sets: sets(0, 12, 10), history: sets(0, 10, 9) });
    assert.deepEqual(recs, [{ type: 'reps', weight: null, reps: 12 }]);
  });
});

describe('Rule 12: weeks and streaks', () => {
  test('weeks start on Monday', () => {
    assert.equal(E.weekdayOf('2027-01-04'), 1);
    assert.equal(E.weekStart('2027-01-04'), '2027-01-04');
    assert.equal(E.weekStart('2027-01-10'), '2027-01-04');
    assert.equal(E.weekStart('2027-01-11'), '2027-01-11');
  });
  test('a Sunday belongs to the week before, across a year boundary', () => {
    assert.equal(E.weekStart('2027-01-03'), '2026-12-28');
    assert.equal(E.weekStart('2027-01-01'), '2026-12-28');
  });
  test('adding days crosses months and leap days', () => {
    assert.equal(E.addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(E.addDays('2027-03-01', -1), '2027-02-28');
  });
  const week = (monday, n) => Array.from({ length: n }, (_, i) => E.addDays(monday, i));
  test('the current week does not break the streak before it meets the target', () => {
    const keys = [...week('2026-12-14', 4), ...week('2026-12-21', 4), ...week('2026-12-28', 2)];
    const stats = E.weekStats(keys, '2026-12-30');
    assert.equal(stats.thisWeek, 2);
    assert.equal(stats.streak, 2);
  });
  test('the current week counts once it has met the target', () => {
    const keys = [...week('2026-12-14', 4), ...week('2026-12-21', 4), ...week('2026-12-28', 4)];
    assert.equal(E.weekStats(keys, '2026-12-31').streak, 3);
  });
  test('a week below the target breaks the streak', () => {
    const keys = [...week('2026-12-07', 4), ...week('2026-12-14', 3), ...week('2026-12-21', 4)];
    assert.equal(E.weekStats(keys, '2026-12-29').streak, 1);
  });
  test('no sessions, no streak', () => {
    const stats = E.weekStats([], '2026-12-29');
    assert.equal(stats.streak, 0);
    assert.equal(stats.thisWeek, 0);
  });
  test('the strip covers twelve weeks ending with this one', () => {
    const stats = E.weekStats(week('2026-12-21', 3), '2026-12-29');
    assert.equal(stats.weeks.length, 12);
    assert.deepEqual(stats.weeks[11], { start: '2026-12-28', count: 0 });
    assert.deepEqual(stats.weeks[10], { start: '2026-12-21', count: 3 });
    assert.equal(stats.weeks[0].start, '2026-10-12');
  });
});

describe('Rule 13: volume', () => {
  test('weight x reps over completed sets', () => assert.equal(E.setVolume(sets(95, 12, 11, 9)), 95 * 32));
  test('compared only with the previous session of the same day', () => {
    const a = { id: 'a', dayId: 'upper-a', entries: [] };
    const b = { id: 'b', dayId: 'lower-a', entries: [] };
    const c = { id: 'c', dayId: 'upper-a', entries: [] };
    assert.equal(E.previousSameDay([a, b, c], c), a);
    assert.equal(E.previousSameDay([a, b, c], b), null);
    assert.equal(E.previousSameDay([a, b, c], a), null);
  });
  test('working sets per group per week', () => {
    const sessions = [
      { dateKey: '2027-01-04', entries: [{ exerciseId: 'x', sets: sets(95, 12, 12) }, { exerciseId: 'y', sets: sets(40, 12) }] },
      { dateKey: '2027-01-10', entries: [{ exerciseId: 'x', sets: sets(95, 12) }] },
      { dateKey: '2027-01-11', entries: [{ exerciseId: 'x', sets: sets(95, 12, 12, 12) }] },
    ];
    const groupOf = (id) => ({ x: 'Chest', y: 'Back' })[id];
    assert.deepEqual(E.weeklySetsByGroup(sessions, '2027-01-04', groupOf), { Chest: 3, Back: 1 });
  });
});

describe('Rule 14: rest timer', () => {
  test('counts down from timestamps', () => {
    assert.equal(E.restRemaining(150000, 0), 150);
    assert.equal(E.restRemaining(150000, 144500), 6);
    assert.equal(E.restRemaining(150000, 150000), 0);
  });
  test('stays at zero after the end, however long the app was away', () => {
    assert.equal(E.restRemaining(150000, 900000), 0);
  });
});

describe('Prefill for a new session', () => {
  const prescribed = { sets: 3, lo: 8, hi: 12 };
  test('no target: the lightest loadable weight at the top of the range', () => {
    const out = E.prefillSets({ loadType: 'barbell', prescribed, target: null, start: 45 });
    assert.deepEqual(out, sets(45, 12, 12, 12));
  });
  test('same weight as last time: last session\u2019s reps', () => {
    const out = E.prefillSets({ loadType: 'barbell', prescribed, target: 95, start: 45, lastSets: sets(95, 12, 11, 9) });
    assert.deepEqual(out, sets(95, 12, 11, 9));
  });
  test('heavier than last time: the bottom of the range', () => {
    const out = E.prefillSets({ loadType: 'barbell', prescribed, target: 105, start: 45, lastSets: sets(95, 12, 12, 12) });
    assert.deepEqual(out, sets(105, 8, 8, 8));
  });
  test('lighter than last time: the top of the range', () => {
    const out = E.prefillSets({ loadType: 'barbell', prescribed, target: 85, start: 45, lastSets: sets(95, 8, 7, 7) });
    assert.deepEqual(out, sets(85, 12, 12, 12));
  });
  test('more sets than last time repeats the last known reps', () => {
    const out = E.prefillSets({ loadType: 'barbell', prescribed, target: 95, start: 45, lastSets: sets(95, 12, 11) });
    assert.deepEqual(out, sets(95, 12, 11, 11));
  });
  test('bodyweight starts at the bottom of the range, then follows last time', () => {
    const p = { sets: 3, lo: 8, hi: 15 };
    assert.deepEqual(E.prefillSets({ loadType: 'bodyweight', prescribed: p, target: null, start: null }), sets(0, 8, 8, 8));
    assert.deepEqual(E.prefillSets({ loadType: 'bodyweight', prescribed: p, target: null, start: null, lastSets: sets(0, 12, 10, 9) }), sets(0, 12, 10, 9));
  });
});

describe('Estimated session length', () => {
  test('rounds to five minutes', () => {
    const minutes = E.estimateMinutes([{ sets: 3, rest: 150, warmups: 3 }, { sets: 3, rest: 120 }, { sets: 2, rest: 75 }]);
    assert.equal(minutes % 5, 0);
    assert.ok(minutes > 20 && minutes < 40);
  });
});
