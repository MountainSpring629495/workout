/**
 * The words and number formats the screens use.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  fmtWeight, lb, fmtNumber, fmtPct, fmtSigned, plural, fmtClock, fmtMinutes, localDateKey, dateFromKey, fmtAgo,
  setsText, breakdownText, outcomeText, recordText,
} from '../format.js';

describe('numbers', () => {
  test('weights drop needless decimals and keep real ones', () => {
    assert.equal(fmtWeight(45), '45');
    assert.equal(fmtWeight(227.5), '227.5');
    assert.equal(fmtWeight(12.50), '12.5');
    assert.equal(fmtWeight(63.333333), '63.33');
    assert.equal(lb(48), '48 lb');
  });

  test('large numbers are grouped', () => {
    assert.equal(fmtNumber(11292.4), '11,292');
    assert.equal(fmtNumber(0), '0');
  });
});

describe('changes and counts', () => {
  test('a share is a whole percentage, without a sign', () => {
    assert.equal(fmtPct(0.118), '12%');
    assert.equal(fmtPct(-0.118), '12%');
    assert.equal(fmtPct(0), '0%');
    assert.equal(fmtPct(1), '100%');
    assert.equal(fmtPct(0.004), '0%');
  });

  test('a change carries its sign, and the minus is a real minus sign', () => {
    assert.equal(fmtSigned(10), '+10');
    assert.equal(fmtSigned(2.54), '+2.5');
    assert.equal(fmtSigned(-2.5), '\u22122.5');
    assert.equal(fmtSigned(-0.04), '0');
    assert.equal(fmtSigned(0), '0');
  });

  test('one of a thing, or several', () => {
    assert.equal(plural(1, 'session'), '1 session');
    assert.equal(plural(0, 'session'), '0 sessions');
    assert.equal(plural(12, 'record'), '12 records');
  });
});

describe('time', () => {
  test('a rest or a short workout reads as minutes and seconds', () => {
    assert.equal(fmtClock(0), '0:00');
    assert.equal(fmtClock(5), '0:05');
    assert.equal(fmtClock(150), '2:30');
    assert.equal(fmtClock(3599), '59:59');
  });

  test('past an hour the hours are shown', () => {
    assert.equal(fmtClock(3600), '1:00:00');
    assert.equal(fmtClock(3725), '1:02:05');
    assert.equal(fmtClock(7 * 3600 + 5), '7:00:05');
  });

  test('a clock never goes below zero and rounds to the second', () => {
    assert.equal(fmtClock(-4), '0:00');
    assert.equal(fmtClock(89.6), '1:30');
  });

  test('durations read as minutes, then hours and minutes', () => {
    assert.equal(fmtMinutes(0), '0 min');
    assert.equal(fmtMinutes(44.4), '44 min');
    assert.equal(fmtMinutes(60), '1 h');
    assert.equal(fmtMinutes(65), '1 h 5 min');
    assert.equal(fmtMinutes(-3), '0 min');
  });
});

describe('days', () => {
  test('a timestamp belongs to its local calendar day', () => {
    assert.equal(localDateKey(new Date(2026, 11, 24, 0, 0, 1)), '2026-12-24');
    assert.equal(localDateKey(new Date(2026, 11, 24, 23, 59, 59)), '2026-12-24');
    assert.equal(localDateKey(new Date(2027, 0, 3, 9)), '2027-01-03');
    assert.equal(dateFromKey('2026-12-24').getDate(), 24);
    assert.equal(dateFromKey('2026-12-24').getHours(), 12);
  });

  test('how long ago counts calendar days, not hours', () => {
    const now = new Date(2026, 11, 24, 8, 0).getTime();
    assert.equal(fmtAgo(new Date(2026, 11, 24, 7, 0).toISOString(), now), 'today');
    // Late last night is yesterday, although it is under a day ago.
    assert.equal(fmtAgo(new Date(2026, 11, 23, 23, 30).toISOString(), now), 'yesterday');
    assert.equal(fmtAgo(new Date(2026, 11, 21, 12, 0).toISOString(), now), '3 days ago');
    assert.equal(fmtAgo(new Date(2026, 10, 25, 12, 0).toISOString(), now), '29 days ago');
    // A month or more back, the date itself.
    assert.match(fmtAgo(new Date(2026, 9, 1, 12, 0).toISOString(), now), /2026/);
    // A clock set back does not produce "in the future".
    assert.equal(fmtAgo(new Date(2026, 11, 25, 12, 0).toISOString(), now), 'today');
  });
});

describe('sets and loads in words', () => {
  test('sets at one weight are written once, with their reps', () => {
    assert.equal(setsText([{ weight: 95, reps: 12 }, { weight: 95, reps: 12 }, { weight: 95, reps: 10 }]), '95 lb \u00d7 12, 12, 10');
    assert.equal(setsText([{ weight: 95, reps: 12 }, { weight: 105, reps: 8 }]), '95 \u00d7 12 \u00b7 105 \u00d7 8');
    assert.equal(setsText([{ weight: 0, reps: 8 }, { weight: 0, reps: 7 }], true), '8, 7 reps');
    assert.equal(setsText([]), 'No sets');
    assert.equal(setsText(null), 'No sets');
  });

  test('each kind of load says how to set it up', () => {
    assert.equal(breakdownText({ kind: 'bar', perSide: [] }), 'Bar only');
    assert.equal(breakdownText({ kind: 'bar', perSide: [25, 2.5] }), '25 + 2.5 per side');
    assert.equal(breakdownText({ kind: 'landmine', plates: [] }), 'No plates, bar only');
    assert.equal(breakdownText({ kind: 'landmine', plates: [25, 10] }), '25 + 10 on the end');
    assert.equal(breakdownText({ kind: 'cable', pin: 50, horn: [] }), 'Pin at 50');
    assert.equal(breakdownText({ kind: 'cable', pin: 50, horn: [5, 2.5] }), 'Pin at 50, plus 5 + 2.5 on the horn');
    assert.equal(breakdownText({ kind: 'dumbbell', each: 22.5 }), '22.5 in each hand');
    assert.equal(breakdownText(null), '');
  });
});

describe('results in words', () => {
  const prescribed = { sets: 3, lo: 8, hi: 12, rest: 150 };
  const bar = { load: 'barbell' };

  test('progress names the next weight', () => {
    assert.equal(outcomeText({ outcome: 'progress', nextTarget: 105, prescribed }, bar), 'Next time: 105 lb');
  });

  test('a hold says what to aim for, or why the weight cannot move', () => {
    assert.equal(outcomeText({ outcome: 'hold', nextTarget: 95, repGoal: 14, prescribed }, bar), 'Stay at 95 lb and aim for 14 reps');
    assert.equal(outcomeText({ outcome: 'hold', nextTarget: 245, atMax: true, prescribed }, bar), 'Stay at 245 lb. This is the heaviest weight you can load, so add reps.');
    assert.equal(outcomeText({ outcome: 'hold', nextTarget: 10, stepTooLarge: true, prescribed }, { load: 'cable' }), 'Stay at 10 lb. The next weight up is too big a jump. Smaller plates would let you move on.');
    assert.equal(outcomeText({ outcome: 'hold', nextTarget: null, prescribed }, { load: 'bodyweight' }), 'Aim for 12 reps on every set');
  });

  test('a miss holds the weight; two in a row take it down', () => {
    assert.equal(outcomeText({ outcome: 'miss', nextTarget: 95, prescribed }, bar), 'Stay at 95 lb and aim for at least 8 reps on every set');
    assert.equal(outcomeText({ outcome: 'miss', nextTarget: 85, deload: true, prescribed }, bar), 'Two misses in a row. Next time: 85 lb, then build back up.');
  });

  test('the top of a bodyweight range points at a harder variation', () => {
    assert.equal(outcomeText({ outcome: 'top', prescribed }, { load: 'bodyweight', harder: 'Hanging Leg Raise' }), 'Top of the range reached. Try a harder variation: Hanging Leg Raise.');
    assert.equal(outcomeText({ outcome: 'top', prescribed }, { load: 'bodyweight' }), 'Top of the range reached. Try a harder variation.');
  });

  test('an exercise that was skipped keeps its target', () => {
    assert.equal(outcomeText({ outcome: 'skipped', nextTarget: 95, prescribed }, bar), 'Not done. The target stays at 95 lb.');
    assert.equal(outcomeText({ outcome: 'skipped', nextTarget: null, prescribed }, bar), 'Not done');
  });

  test('records say what was beaten', () => {
    assert.equal(recordText({ type: 'e1rm', value: 126.67, weight: 95, reps: 10 }), 'Best estimated 1RM: 127 lb (95 \u00d7 10)');
    assert.equal(recordText({ type: 'weight', weight: 105, reps: 9 }, 8), 'Heaviest for 8+ reps: 105 lb \u00d7 9');
    assert.equal(recordText({ type: 'reps', weight: 95, reps: 13 }), 'Most reps at 95 lb: 13');
    assert.equal(recordText({ type: 'reps', weight: null, reps: 11 }), 'Most reps in a set: 11');
  });
});
