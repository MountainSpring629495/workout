// The workout flow on the stored document: start, log, finish, resume, swap.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDoc, migrate, SCHEMA_VERSION } from '../model.js';
import * as S from '../session.js';
import { DAYS, dayById } from '../program.js';
import { outcomeText } from '../format.js';

const T0 = Date.parse('2027-01-04T17:00:00Z'); // a Monday, midday in the Americas
const iso = (ms) => new Date(ms).toISOString();

/** Start the next workout, tick every set as prefilled, and finish it. */
function runWorkout(doc, startMs, edit) {
  S.startSession(doc, iso(startMs));
  if (edit) edit(doc.activeSession);
  let t = startMs;
  doc.activeSession.entries.forEach((entry, ei) => {
    entry.sets.forEach((_, si) => { t += 60000; S.toggleSet(doc, ei, si, t); });
  });
  return S.finishSession(doc, iso(t + 60000));
}

describe('Starting a workout', () => {
  test('the first workout is Upper A with every exercise', () => {
    const doc = defaultDoc();
    const active = S.startSession(doc, iso(T0));
    assert.equal(active.dayId, 'upper-a');
    assert.deepEqual(active.entries.map((e) => e.exerciseId), DAYS[0].slots.map((s) => s.exercise));
  });

  test('ease-in: three-set exercises start at two sets', () => {
    const doc = defaultDoc();
    const active = S.startSession(doc, iso(T0));
    assert.deepEqual(active.entries.map((e) => e.sets.length), [2, 2, 2, 2, 2, 2]);
  });

  test('with ease-in off the full sets are prescribed', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    const active = S.startSession(doc, iso(T0));
    assert.deepEqual(active.entries.map((e) => e.sets.length), [3, 3, 3, 3, 2, 2]);
  });

  test('no target yet: the lightest loadable weight, and no warm-ups', () => {
    const doc = defaultDoc();
    const active = S.startSession(doc, iso(T0));
    assert.equal(active.entries[0].sets[0].weight, 45); // barbell
    assert.equal(active.entries[1].sets[0].weight, 10); // cable
    assert.equal(active.entries[2].sets[0].weight, 48); // Smith
    assert.deepEqual(active.entries[0].warmups, []);
  });

  test('a target brings warm-ups for the first exercise only', () => {
    const doc = defaultDoc();
    doc.exercises['bench-press'] = { target: 135, misses: 0 };
    doc.exercises['seated-cable-row'] = { target: 60, misses: 0 };
    const active = S.startSession(doc, iso(T0));
    assert.deepEqual(active.entries[0].warmups.map((w) => `${w.weight}x${w.reps}`), ['45x10', '65x5', '105x3']);
    assert.deepEqual(active.entries[1].warmups, []);
    assert.equal(active.entries[0].sets[0].weight, 135);
  });

  test('a target that can no longer be loaded moves to the nearest loadable weight', () => {
    const doc = defaultDoc();
    doc.exercises['bench-press'] = { target: 70, misses: 0 };
    assert.equal(S.startSession(doc, iso(T0)).entries[0].sets[0].weight, 65);
  });
});

describe('Logging sets', () => {
  test('ticking a set starts the rest timer from the exercise\u2019s rest', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    assert.deepEqual(doc.activeSession.rest, { endsAt: T0 + 1000 + 150000, total: 150, exerciseId: 'bench-press' });
    assert.equal(doc.activeSession.entries[0].sets[0].doneAt, iso(T0 + 1000));
  });

  test('unticking clears the set and the timer', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    S.toggleSet(doc, 0, 0, T0 + 2000);
    assert.equal(doc.activeSession.entries[0].sets[0].doneAt, null);
    assert.equal(doc.activeSession.rest, null);
  });

  test('finishing an exercise opens the next one', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    assert.equal(doc.activeSession.open, 0);
    S.toggleSet(doc, 0, 1, T0 + 2000);
    assert.equal(doc.activeSession.open, 1);
  });

  test('the last set of the workout starts no timer', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    let last;
    doc.activeSession.entries.forEach((entry, ei) => entry.sets.forEach((_, si) => { last = S.toggleSet(doc, ei, si, T0 + 1000); }));
    assert.equal(last.allDone, true);
    assert.equal(doc.activeSession.rest, null);
  });

  test('changing a weight carries to the sets still to come', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    S.setWeight(doc, 0, 1, 65);
    assert.deepEqual(doc.activeSession.entries[0].sets.map((s) => s.weight), [45, 65, 65]);
  });

  test('fewer reps than prefilled lowers the prefill of later sets', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    S.startSession(doc, iso(T0));
    S.setReps(doc, 0, 0, 10);
    S.toggleSet(doc, 0, 0, T0 + 1000);
    assert.deepEqual(doc.activeSession.entries[0].sets.map((s) => s.reps), [10, 10, 10]);
  });

  test('extra sets can be added and removed', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.addSet(doc, 0);
    assert.equal(doc.activeSession.entries[0].sets.length, 3);
    S.removeExtraSet(doc, 0);
    S.removeExtraSet(doc, 0);
    assert.equal(doc.activeSession.entries[0].sets.length, 2);
  });

  test('the rest timer can be extended and skipped', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0);
    S.extendRest(doc, 30);
    assert.equal(doc.activeSession.rest.endsAt, T0 + 180000);
    S.clearRest(doc);
    assert.equal(doc.activeSession.rest, null);
  });
});

describe('Finishing a workout', () => {
  test('logs the session, sets targets and moves the rotation on', () => {
    const doc = defaultDoc();
    const session = runWorkout(doc, T0);
    assert.equal(doc.sessions.length, 1);
    assert.equal(doc.activeSession, null);
    assert.equal(doc.rotationIndex, 1);
    assert.equal(S.nextDay(doc).id, 'lower-a');
    assert.equal(session.dayId, 'upper-a');
    assert.equal(session.id, iso(T0));
    // 45 x 12, 12 with a goal of 17 (45 -> 55 lb) holds at 45.
    assert.equal(session.entries[0].outcome, 'hold');
    assert.equal(session.entries[0].repGoal, 17);
    assert.deepEqual(doc.exercises['bench-press'], { target: 45, misses: 0 });
    assert.deepEqual(Object.keys(session.entries[0]), [
      'exerciseId', 'prescribed', 'sets', 'outcome', 'nextTarget', 'repGoal', 'deload', 'stepTooLarge', 'atMax',
    ]);
    assert.deepEqual(session.entries[0].prescribed, { sets: 2, lo: 8, hi: 12 });
  });

  test('the engine follows what was logged', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    const session = runWorkout(doc, T0, (active) => {
      for (const set of active.entries[0].sets) { set.weight = 95; set.reps = 12; }
    });
    assert.equal(session.entries[0].outcome, 'progress');
    assert.equal(doc.exercises['bench-press'].target, 105);
  });

  test('a workout with no completed sets is not logged', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    assert.equal(S.finishSession(doc, iso(T0 + 1000)), null);
    assert.equal(doc.sessions.length, 0);
    assert.equal(doc.rotationIndex, 0);
    assert.equal(doc.activeSession, null);
  });

  test('skipped exercises keep their record', () => {
    const doc = defaultDoc();
    doc.exercises['cable-curl'] = { target: 30, misses: 1 };
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    const session = S.finishSession(doc, iso(T0 + 2000));
    assert.equal(session.entries[5].outcome, 'skipped');
    assert.deepEqual(doc.exercises['cable-curl'], { target: 30, misses: 1 });
    assert.equal(doc.exercises['seated-cable-row'], undefined);
  });

  test('two misses in a row deload through the stored record', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    doc.exercises['bench-press'] = { target: 95, misses: 0 };
    const miss = (active) => { active.entries[0].sets.forEach((s, i) => { s.reps = [8, 7, 6][i]; }); };
    runWorkout(doc, T0, miss);
    assert.deepEqual(doc.exercises['bench-press'], { target: 95, misses: 1 });
    for (let i = 1; i <= 3; i++) runWorkout(doc, T0 + i * 86400000);
    const second = runWorkout(doc, T0 + 7 * 86400000, miss);
    assert.equal(second.entries[0].deload, true);
    assert.deepEqual(doc.exercises['bench-press'], { target: 85, misses: 0 });
  });

  test('the rotation runs through all four days and wraps', () => {
    const doc = defaultDoc();
    const days = [];
    for (let i = 0; i < 5; i++) days.push(runWorkout(doc, T0 + i * 86400000).dayId);
    assert.deepEqual(days, ['upper-a', 'lower-a', 'upper-b', 'lower-b', 'upper-a']);
  });

  test('ease-in ends after two completions of each day', () => {
    const doc = defaultDoc();
    for (let i = 0; i < 8; i++) runWorkout(doc, T0 + i * 86400000);
    assert.deepEqual(doc.sessions.slice(0, 8).map((s) => s.entries[0].prescribed.sets), [2, 2, 2, 2, 2, 2, 2, 2]);
    const ninth = runWorkout(doc, T0 + 8 * 86400000);
    assert.equal(ninth.dayId, 'upper-a');
    assert.deepEqual(ninth.entries.map((e) => e.prescribed.sets), [3, 3, 3, 3, 2, 2]);
  });

  test('one progression record is shared across days', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    runWorkout(doc, T0, (active) => {
      for (const set of active.entries[3].sets) { set.weight = 60; set.reps = 10; } // lat pulldown on Upper A
    });
    assert.equal(doc.exercises['lat-pulldown'].target, 60);
    runWorkout(doc, T0 + 86400000);
    const upperB = S.startSession(doc, iso(T0 + 2 * 86400000));
    assert.equal(upperB.dayId, 'upper-b');
    assert.equal(upperB.entries[2].exerciseId, 'lat-pulldown');
    assert.deepEqual(upperB.entries[2].sets.map((s) => [s.weight, s.reps]), [[60, 10], [60, 10], [60, 10]]);
  });
});

describe('A workout in progress survives closing the app', () => {
  test('the document round-trips through JSON unchanged', () => {
    const doc = defaultDoc();
    doc.exercises['bench-press'] = { target: 135, misses: 0 };
    S.startSession(doc, iso(T0));
    S.toggleWarmup(doc, 0, 0);
    S.toggleSet(doc, 0, 0, T0 + 5000);
    const restored = migrate(JSON.parse(JSON.stringify(doc)));
    assert.deepEqual(restored, doc);
    S.toggleSet(restored, 0, 1, T0 + 200000);
    assert.equal(restored.activeSession.open, 1);
  });
});

describe('Swapping to an alternate', () => {
  test('a dumbbell alternate needs dumbbells', () => {
    const doc = defaultDoc();
    doc.settings.dumbbells = [];
    assert.equal(S.swapSlot(doc, 'upper-a', 2), false);
    doc.settings.dumbbells = [15, 20, 25];
    assert.equal(S.swapSlot(doc, 'upper-a', 2), true);
    assert.equal(doc.slotOverrides['upper-a:2'], 'db-shoulder-press');
    assert.equal(S.exerciseForSlot(doc, dayById('upper-a'), 2), 'db-shoulder-press');
  });

  test('the swap is kept for future sessions and can be undone', () => {
    const doc = defaultDoc();
    assert.equal(S.swapSlot(doc, 'upper-a', 0), true);
    assert.equal(S.startSession(doc, iso(T0)).entries[0].exerciseId, 'smith-bench-press');
    assert.equal(S.swapSlot(doc, 'upper-a', 0), true);
    assert.deepEqual(doc.slotOverrides, {});
    assert.equal(doc.activeSession.entries[0].exerciseId, 'bench-press');
    assert.equal(doc.activeSession.entries[0].sets[0].weight, 45);
  });

  test('an exercise that has a set done cannot be swapped mid-workout', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    assert.equal(S.swapSlot(doc, 'upper-a', 0), false);
    assert.equal(doc.activeSession.entries[0].exerciseId, 'bench-press');
  });

  test('a slot with no alternate cannot be swapped', () => {
    assert.equal(S.swapSlot(defaultDoc(), 'upper-a', 4), false);
  });

  test('a swap falls back when its equipment is removed', () => {
    const doc = defaultDoc();
    doc.settings.dumbbells = [15, 20];
    S.swapSlot(doc, 'upper-a', 2);
    doc.settings.dumbbells = [];
    assert.equal(S.exerciseForSlot(doc, dayById('upper-a'), 2), 'smith-shoulder-press');
  });

  test('the alternate keeps its own record', () => {
    const doc = defaultDoc();
    S.swapSlot(doc, 'lower-a', 0); // back squat -> Smith squat, the same exercise as Lower B
    doc.rotationIndex = 1;
    runWorkout(doc, T0);
    assert.ok(doc.exercises['smith-squat']);
    assert.equal(doc.exercises['back-squat'], undefined);
  });
});

describe('Figures for the screens', () => {
  test('the summary compares volume with the previous session of the same day', () => {
    const doc = defaultDoc();
    for (let i = 0; i < 5; i++) runWorkout(doc, T0 + i * 86400000, i === 4 ? (active) => { for (const e of active.entries) for (const s of e.sets) s.reps += 1; } : null);
    const first = S.sessionSummary(doc, doc.sessions[0]);
    assert.equal(first.previous, null);
    assert.equal(first.change, null);
    assert.equal(first.done, 12);
    assert.equal(first.planned, 12);
    const fifth = S.sessionSummary(doc, doc.sessions[4]);
    assert.equal(fifth.previous, doc.sessions[0]);
    assert.ok(fifth.change > 0);
    assert.ok(fifth.records.length > 0);
  });

  test('a session in two figures is the summary\u2019s sets and minutes, read from that session alone', () => {
    const doc = defaultDoc();
    for (let i = 0; i < 5; i++) runWorkout(doc, T0 + i * 86400000);
    for (const session of doc.sessions) {
      const sum = S.sessionSummary(doc, session);
      assert.deepEqual(S.sessionBrief(session), { done: sum.done, minutes: sum.minutes });
    }
    assert.deepEqual(S.sessionBrief(doc.sessions[0]), { done: 12, minutes: 13 });
    // A session with no end on record has no length; one that ended at once still counts a minute.
    assert.deepEqual(S.sessionBrief({ ...doc.sessions[0], finishedAt: undefined }), { done: 12, minutes: 0 });
    assert.deepEqual(S.sessionBrief({ ...doc.sessions[0], finishedAt: doc.sessions[0].startedAt }), { done: 12, minutes: 1 });
  });

  test('the week overview counts sessions by local day', () => {
    const doc = defaultDoc();
    runWorkout(doc, T0);
    runWorkout(doc, T0 + 86400000);
    const week = S.weekOverview(doc, T0 + 86400000 + 3600000);
    assert.equal(week.thisWeek, 2);
    assert.equal(week.doneToday, true);
    assert.deepEqual([...week.trainedDays].sort(), [1, 2]);
    assert.equal(S.weekOverview(doc, T0 + 2 * 86400000).doneToday, false);
  });

  test('weekly sets by group follow the exercises logged', () => {
    const doc = defaultDoc();
    runWorkout(doc, T0);
    const { done, planned } = S.weeklyGroupSets(doc, '2027-01-04');
    assert.deepEqual(done, { Chest: 2, Back: 4, Shoulders: 2, Arms: 4 });
    assert.equal(planned.Back, 12);
  });

  test('the trend has one point per session', () => {
    const doc = defaultDoc();
    for (let i = 0; i < 5; i++) runWorkout(doc, T0 + i * 86400000);
    assert.equal(S.trendSeries(doc, 'bench-press', 'e1rm').length, 2);
    assert.deepEqual(S.trendSeries(doc, 'bench-press', 'top').map((p) => p.value), [45, 45]);
    assert.equal(S.trendSeries(doc, 'bench-press', 'e1rm')[0].value, 63);
    assert.deepEqual(S.trendSeries(doc, 'hanging-knee-raise').map((p) => p.value), [8]);
    assert.equal(S.loggedExercises(doc)[0], 'bench-press');
  });

  test('a backup is prompted after every fourth workout not yet backed up', () => {
    const doc = defaultDoc();
    const due = [];
    for (let i = 0; i < 8; i++) { runWorkout(doc, T0 + i * 86400000); due.push(S.backupDue(doc)); }
    assert.deepEqual(due, [false, false, false, true, false, false, false, true]);
    doc.lastBackupAt = iso(T0 + 9 * 86400000);
    assert.equal(S.sessionsSinceBackup(doc), 0);
    assert.equal(S.backupDue(doc), false);
  });

  test('the estimated length is about an hour or less', () => {
    const doc = defaultDoc();
    doc.settings.easeIn = false;
    for (const day of DAYS) {
      const minutes = S.dayEstimateMinutes(doc, day);
      assert.ok(minutes >= 40 && minutes <= 60, `${day.id}: ${minutes}`);
    }
  });
});

describe('The stored document', () => {
  test('a new document is valid and at the current schema version', () => {
    const doc = defaultDoc();
    assert.equal(doc.schemaVersion, SCHEMA_VERSION);
    assert.deepEqual(migrate(JSON.parse(JSON.stringify(doc))), doc);
    assert.deepEqual(doc.settings.trainingDays, [1, 2, 4, 5]);
  });

  test('the example document in the brief loads, and fills in what it lacks', () => {
    const doc = migrate({
      schemaVersion: 1,
      settings: {
        units: 'lb', barWeight: 45, smithBarWeight: 48,
        platePairs: { 45: 1, 25: 1, 15: 1, 10: 1, 5: 1 },
        dumbbells: [], cable: { step: 10, max: 220, hornPlates: [5] },
        trainingDays: [1, 2, 4, 5], easeIn: true, timerSound: true,
      },
      slotOverrides: {},
      exercises: { 'bench-press': { target: 95, misses: 0 } },
      rotationIndex: 0,
      sessions: [{
        id: '2027-01-04T13:02:11Z', dayId: 'upper-a', startedAt: '2027-01-04T13:02:11Z', finishedAt: '2027-01-04T13:58:40Z',
        entries: [{
          exerciseId: 'bench-press', prescribed: { sets: 3, lo: 8, hi: 12 },
          sets: [{ weight: 95, reps: 12, doneAt: '2027-01-04T13:10:02Z' }], outcome: 'hold', nextTarget: 95,
        }],
      }],
      activeSession: null,
      lastBackupAt: null,
    });
    assert.equal(doc.setupComplete, true);
    assert.deepEqual(doc.settings.increments, { standard: 5, heavyLower: 10, heavyLowerFrom: 150 });
    assert.equal(doc.sessions.length, 1);
  });

  test('a backup from a newer version is refused', () => {
    assert.throws(() => migrate({ ...defaultDoc(), schemaVersion: SCHEMA_VERSION + 1 }), /newer version/);
  });

  test('a file that is not a backup is refused', () => {
    assert.throws(() => migrate(null), /not a workout backup/);
    assert.throws(() => migrate([]), /not a workout backup/);
    assert.throws(() => migrate({ hello: 'world' }), /not a workout backup/);
  });

  test('a damaged log is refused', () => {
    const doc = defaultDoc();
    doc.sessions = [{ dayId: 'upper-a' }];
    assert.throws(() => migrate(doc), /damaged/);
    const bad = defaultDoc();
    bad.settings.cable.step = 0;
    assert.throws(() => migrate(bad), /cable stack/);
  });
});

describe('Making a loaded document safe', () => {
  test('a healthy workout in progress is left exactly as it was', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    const before = JSON.parse(JSON.stringify(doc));
    assert.deepEqual(S.repairDoc(doc), before);
  });

  test('a workout for a day the program no longer has is dropped, and the log is kept', () => {
    const doc = defaultDoc();
    runWorkout(doc, T0);
    S.startSession(doc, iso(T0 + 86400000));
    doc.activeSession.dayId = 'push-day';
    const log = JSON.parse(JSON.stringify(doc.sessions));
    S.repairDoc(doc);
    assert.equal(doc.activeSession, null);
    assert.deepEqual(doc.sessions, log);
  });

  test('a workout with an exercise the program no longer has is dropped', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    doc.activeSession.entries[2].exerciseId = 'cable-crossover';
    assert.equal(S.repairDoc(doc).activeSession, null);
  });

  test('a workout with a set that is not a number is dropped', () => {
    for (const damage of [
      (a) => { a.entries[0].sets[0].weight = 'heavy'; },
      (a) => { a.entries[0].sets = []; },
      (a) => { a.entries[0].prescribed = null; },
      (a) => { a.entries = []; },
      (a) => { a.startedAt = 'yesterday'; },
      (a) => { a.entries[1].slot = 99; },
    ]) {
      const doc = defaultDoc();
      S.startSession(doc, iso(T0));
      damage(doc.activeSession);
      assert.equal(S.repairDoc(doc).activeSession, null);
    }
  });

  test('a bad open exercise or rest timer is reset without losing the workout', () => {
    const doc = defaultDoc();
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 1000);
    doc.activeSession.open = 42;
    doc.activeSession.rest = { endsAt: 'soon', total: 0 };
    S.repairDoc(doc);
    assert.equal(doc.activeSession.open, 0);
    assert.equal(doc.activeSession.rest, null);
    assert.equal(doc.activeSession.entries[0].sets[0].doneAt, iso(T0 + 1000));
  });

  test('the rotation index is brought back into range', () => {
    const doc = defaultDoc();
    doc.rotationIndex = 6;
    assert.equal(S.repairDoc(doc).rotationIndex, 2);
    doc.rotationIndex = -1;
    assert.equal(S.repairDoc(doc).rotationIndex, 0);
    doc.rotationIndex = 1.5;
    assert.equal(S.repairDoc(doc).rotationIndex, 0);
  });

  test('a swap that no longer matches the program is forgotten', () => {
    const doc = defaultDoc();
    const day = DAYS[0];
    const slotIndex = day.slots.findIndex((slot) => slot.alternate);
    const good = S.slotKey(day.id, slotIndex);
    doc.slotOverrides = {
      [good]: day.slots[slotIndex].alternate,
      'upper-a:99': 'bench-press',
      'push-day:0': 'bench-press',
      [S.slotKey(DAYS[1].id, 0)]: 'not-an-exercise',
    };
    S.repairDoc(doc);
    assert.deepEqual(doc.slotOverrides, { [good]: day.slots[slotIndex].alternate });
  });

  test('a repaired document still plans and runs every day', () => {
    const doc = S.repairDoc(defaultDoc());
    for (let i = 0; i < 4; i++) assert.ok(runWorkout(doc, T0 + i * 86400000));
    assert.equal(doc.sessions.length, 4);
  });

  test('an exercise the program has since dropped stays in the log, and every figure is still worked out', () => {
    const doc = defaultDoc();
    runWorkout(doc, T0);
    doc.sessions[0].entries[1].exerciseId = 'cable-crossover'; // as if program.js no longer had it
    doc.exercises['cable-crossover'] = { target: 60, misses: 0 };
    runWorkout(doc, T0 + 86400000);

    const loaded = S.repairDoc(migrate(JSON.parse(JSON.stringify(doc))));
    assert.deepEqual(loaded.sessions, doc.sessions);

    const sum = S.sessionSummary(loaded, loaded.sessions[0]);
    assert.equal(sum.done, 12);
    assert.ok(sum.volume > 0);
    assert.ok(sum.records.every((r) => r.exerciseId !== 'cable-crossover'));
    // It is no longer offered on the dashboard, and it counts toward no muscle group.
    assert.ok(!S.loggedExercises(loaded).includes('cable-crossover'));
    const week = S.weekOverview(loaded, T0 + 2 * 86400000);
    assert.equal(week.thisWeek, 2);
    const { done } = S.weeklyGroupSets(loaded, week.weekStart);
    assert.equal(done.Back, 2); // the lat pulldown; the two sets of the dropped row are left out
    // The words on the summary do not need the exercise either.
    const entry = loaded.sessions[0].entries[1];
    assert.match(outcomeText(entry, undefined), /^Stay at 10 lb/);
    assert.equal(outcomeText(entry, undefined), outcomeText(entry, { load: 'cable' }));
    // The program goes on as it stands.
    assert.equal(S.startSession(loaded, iso(T0 + 2 * 86400000)).dayId, 'upper-b');
  });
});
