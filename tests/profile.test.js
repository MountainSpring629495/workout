// Overall or Focus: the program a phone follows, and what a change of program keeps.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDoc, migrate } from '../model.js';
import * as S from '../session.js';
import * as A from '../analytics.js';
import { EXERCISES, PROGRAMS } from '../program.js';
import { localDateKey, outcomeText } from '../format.js';

const T0 = Date.parse('2027-01-04T17:00:00Z'); // a Monday, midday in the Americas
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const clone = (value) => JSON.parse(JSON.stringify(value));

/** Start the next workout, tick every set as prefilled, and finish it. */
function runWorkout(doc, startMs) {
  S.startSession(doc, iso(startMs));
  let t = startMs;
  doc.activeSession.entries.forEach((entry, ei) => {
    entry.sets.forEach((_, si) => { t += 60000; S.toggleSet(doc, ei, si, t); });
  });
  return S.finishSession(doc, iso(t + 60000));
}

const following = (profile) => {
  const doc = defaultDoc();
  doc.setupComplete = true;
  assert.equal(S.setProfile(doc, profile), true);
  return doc;
};

describe('The program a phone follows is part of its settings', () => {
  test('a new document follows Overall', () => {
    const doc = defaultDoc();
    assert.equal(doc.settings.profile, 'overall');
    assert.equal(S.nextDay(doc).id, 'upper-a');
    assert.equal(S.daysOf(doc), PROGRAMS.overall.days);
  });

  test('a document from before there was a choice follows Overall, and is otherwise untouched', () => {
    const now = defaultDoc();
    const old = clone(now);
    delete old.settings.profile;
    assert.deepEqual(migrate(old), now);
  });

  test('a program this version does not have falls back to Overall', () => {
    for (const value of ['powerlifting', '', null, 7, ['focus'], { id: 'focus' }]) {
      const doc = clone(defaultDoc());
      doc.settings.profile = value;
      assert.equal(migrate(doc).settings.profile, 'overall', JSON.stringify(value));
    }
  });

  test('Focus survives a backup and a restore, with the place in its rotation', () => {
    const doc = following('focus');
    runWorkout(doc, T0);
    const restored = S.repairDoc(migrate(clone(doc)));
    assert.equal(restored.settings.profile, 'focus');
    assert.equal(S.nextDay(restored).id, 'focus-upper');
    assert.deepEqual(restored, doc);
  });
});

describe('Following Focus', () => {
  test('the rotation runs Glutes A, Upper, Glutes B, Glutes C, and wraps', () => {
    const doc = following('focus');
    const seen = [];
    for (let i = 0; i < 9; i++) seen.push(runWorkout(doc, T0 + i * DAY).dayId);
    assert.deepEqual(seen, ['glutes-a', 'focus-upper', 'glutes-b', 'glutes-c', 'glutes-a', 'focus-upper', 'glutes-b', 'glutes-c', 'glutes-a']);
  });

  test('every day is planned, started and finished on the equipment a new set-up has', () => {
    const doc = following('focus');
    doc.settings.easeIn = false;
    for (let round = 0; round < 2; round++) {
      PROGRAMS.focus.days.forEach((day, i) => {
        const session = runWorkout(doc, T0 + (round * 7 + i) * DAY);
        assert.equal(session.dayId, day.id);
        assert.deepEqual(session.entries.map((e) => e.exerciseId), day.slots.map((s) => s.exercise));
        assert.deepEqual(session.entries.map((e) => e.sets.length), day.slots.map((s) => s.sets));
        for (const entry of session.entries) {
          const exercise = EXERCISES[entry.exerciseId];
          for (const set of entry.sets) {
            assert.ok(Number.isFinite(set.weight) && Number.isFinite(set.reps) && set.reps > 0, `${day.id} ${entry.exerciseId}`);
            if (exercise.load === 'bodyweight') assert.equal(set.weight, 0);
            else assert.ok(set.weight > 0, `${entry.exerciseId} has a weight`);
          }
          // What happens next can be said in words for every one of them.
          assert.ok(outcomeText(entry, exercise).length > 5, entry.exerciseId);
        }
      });
    }
    assert.equal(doc.sessions.length, 8);
    // Every weighted lift of the program now has a target, and every bodyweight lift has none.
    for (const day of PROGRAMS.focus.days) {
      for (const slot of day.slots) {
        const record = doc.exercises[slot.exercise];
        if (EXERCISES[slot.exercise].load === 'bodyweight') assert.equal(record?.target ?? null, null, slot.exercise);
        else assert.ok(record.target > 0, slot.exercise);
      }
    }
  });

  test('the first lift of each day gets its warm-ups once it has a target', () => {
    const doc = following('focus');
    doc.exercises['smith-hip-thrust'] = { target: 138, misses: 0 };
    const active = S.startSession(doc, iso(T0));
    assert.equal(active.entries[0].exerciseId, 'smith-hip-thrust');
    assert.deepEqual(active.entries[0].warmups.map((w) => `${w.weight}x${w.reps}`), ['48x10', '68x5', '108x3']);
    for (const entry of active.entries.slice(1)) assert.deepEqual(entry.warmups, []);
  });

  test('ease-in holds its three-set lifts to two sets for the first two times through each day', () => {
    const doc = following('focus');
    const sets = () => S.planDay(doc, S.nextDay(doc)).map((p) => p.prescribed.sets);
    assert.deepEqual(sets(), [2, 2, 2, 2, 2]);
    for (let i = 0; i < 8; i++) runWorkout(doc, T0 + i * DAY);
    assert.deepEqual(sets(), [3, 3, 2, 2, 2]);
  });

  test('the sets planned for the week are those of Focus', () => {
    const doc = following('focus');
    const { planned } = S.weeklyGroupSets(doc, localDateKey(T0));
    assert.deepEqual(planned, { 'Hamstrings and glutes': 20, Quads: 7, Core: 6, Shoulders: 11, Back: 8, Chest: 2 });
    const overall = S.weeklyGroupSets(defaultDoc(), localDateKey(T0)).planned;
    assert.equal(overall['Hamstrings and glutes'], 9);
    assert.equal(overall.Arms, 8);
  });

  test('every day is estimated at an hour or less', () => {
    const doc = following('focus');
    doc.settings.easeIn = false;
    for (const day of S.daysOf(doc)) {
      const minutes = S.dayEstimateMinutes(doc, day);
      assert.ok(minutes >= 30 && minutes <= 60, `${day.name}: ${minutes} minutes`);
    }
  });

  test('a dumbbell alternate can be swapped in on a Focus day, and waits for dumbbells where there are none', () => {
    const doc = following('focus');
    const day = PROGRAMS.focus.days[2];
    const lunge = day.slots.findIndex((s) => s.exercise === 'smith-reverse-lunge');
    assert.equal(S.swapSlot(doc, day.id, lunge), true);
    assert.equal(S.planSlot(doc, day, lunge).exerciseId, 'db-reverse-lunge');
    doc.settings.dumbbells = [];
    assert.equal(S.planSlot(doc, day, lunge).exerciseId, 'smith-reverse-lunge', 'with no dumbbells the Smith lift comes back');
  });
});

describe('Changing the program', () => {
  test('keeps the log, the records and the swaps, and starts the new program at its first day', () => {
    const doc = following('overall');
    for (let i = 0; i < 6; i++) runWorkout(doc, T0 + i * DAY);
    S.swapSlot(doc, 'upper-a', 2);
    assert.equal(S.nextDay(doc).id, 'upper-b');
    const before = clone(doc);

    assert.equal(S.setProfile(doc, 'focus'), true);
    assert.equal(doc.settings.profile, 'focus');
    assert.equal(doc.rotationIndex, 0);
    assert.equal(S.nextDay(doc).id, 'glutes-a');
    assert.deepEqual(doc.sessions, before.sessions);
    assert.deepEqual(doc.exercises, before.exercises);
    assert.deepEqual(doc.slotOverrides, before.slotOverrides);
    assert.deepEqual({ ...doc.settings, profile: 'overall' }, before.settings);
  });

  test('a lift that is in both carries its weight across', () => {
    const doc = following('overall');
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + i * DAY);
    const thrust = doc.exercises['smith-hip-thrust'].target;
    const pulldown = doc.exercises['lat-pulldown'].target;
    assert.ok(thrust > 0 && pulldown > 0);
    S.setProfile(doc, 'focus');
    const [glutesA, upper] = S.daysOf(doc);
    assert.equal(S.planSlot(doc, glutesA, 0).target, thrust);
    assert.equal(S.planSlot(doc, upper, 1).target, pulldown);
    // A lift only Focus has starts as any lift does: with no target.
    assert.equal(S.planSlot(doc, glutesA, 3).exerciseId, 'side-lying-leg-raise');
    assert.equal(doc.exercises['smith-reverse-lunge'], undefined);
  });

  test('is refused during a workout, and nothing moves', () => {
    const doc = following('overall');
    runWorkout(doc, T0);
    S.startSession(doc, iso(T0 + DAY));
    const before = clone(doc);
    assert.equal(S.setProfile(doc, 'focus'), false);
    assert.deepEqual(doc, before);
  });

  test('is refused for a program that does not exist', () => {
    const doc = following('overall');
    const before = clone(doc);
    for (const value of ['strength', '', null, undefined, 'constructor']) assert.equal(S.setProfile(doc, value), false);
    assert.deepEqual(doc, before);
  });

  test('choosing the program already followed keeps the place in its rotation', () => {
    const doc = following('focus');
    runWorkout(doc, T0);
    runWorkout(doc, T0 + DAY);
    assert.equal(S.setProfile(doc, 'focus'), true);
    assert.equal(S.nextDay(doc).id, 'glutes-b');
  });

  test('going back starts Overall at Upper A again, with its own swaps still in place', () => {
    const doc = following('overall');
    S.swapSlot(doc, 'upper-a', 2);
    runWorkout(doc, T0);
    S.setProfile(doc, 'focus');
    S.swapSlot(doc, 'glutes-b', 2);
    runWorkout(doc, T0 + DAY);
    S.setProfile(doc, 'overall');
    assert.equal(S.nextDay(doc).id, 'upper-a');
    assert.equal(S.planSlot(doc, S.nextDay(doc), 2).exerciseId, 'db-shoulder-press');
    S.setProfile(doc, 'focus');
    assert.equal(S.planSlot(doc, PROGRAMS.focus.days[2], 2).exerciseId, 'db-reverse-lunge');
  });

  test('ease-in counts each day on its own, so a new program eases in too', () => {
    const doc = following('overall');
    for (let i = 0; i < 8; i++) runWorkout(doc, T0 + i * DAY);
    assert.deepEqual(S.planDay(doc, S.nextDay(doc)).map((p) => p.prescribed.sets), [3, 3, 3, 3, 2, 2]);
    S.setProfile(doc, 'focus');
    assert.deepEqual(S.planDay(doc, S.nextDay(doc)).map((p) => p.prescribed.sets), [2, 2, 2, 2, 2]);
  });
});

describe('The figures, with workouts from both programs in the log', () => {
  const mixed = () => {
    const doc = following('overall');
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + i * DAY);
    S.setProfile(doc, 'focus');
    return doc;
  };

  test('the day shown first is one of the program followed', () => {
    const doc = mixed();
    assert.equal(A.latestDayId(doc), 'glutes-a', 'nothing of Focus is logged yet, so its first day');
    runWorkout(doc, T0 + 7 * DAY);
    runWorkout(doc, T0 + 8 * DAY);
    assert.equal(A.latestDayId(doc), 'focus-upper');
    S.setProfile(doc, 'overall');
    assert.equal(A.latestDayId(doc), 'lower-b', 'back on Overall, its own latest day');
  });

  test('a day belongs to the program followed or it does not', () => {
    const doc = mixed();
    assert.equal(S.inProgram(doc, 'glutes-c'), true);
    assert.equal(S.inProgram(doc, 'upper-a'), false);
    assert.equal(S.inProgram(doc, null), false);
  });

  test('every lift that was logged is listed, those of the program followed first', () => {
    const doc = mixed();
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + (7 + i) * DAY);
    const logged = S.loggedExercises(doc);
    assert.equal(new Set(logged).size, logged.length);
    assert.equal(logged[0], 'smith-hip-thrust');
    assert.ok(logged.includes('bench-press') && logged.includes('pallof-press'));
    const firstOfOverallOnly = logged.indexOf('bench-press');
    for (const id of ['smith-hip-thrust', 'romanian-deadlift', 'side-lying-leg-raise', 'pallof-press']) {
      assert.ok(logged.indexOf(id) < firstOfOverallOnly, `${id} comes before a lift only Overall has`);
    }
  });

  test('every workout still counts toward the week, the records and the trends', () => {
    const doc = mixed();
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + (7 + i) * DAY);
    const todayKey = localDateKey(T0 + 12 * DAY);
    assert.equal(doc.sessions.length, 8);
    assert.equal(A.consistency(doc, todayKey).weeks >= 1, true);
    assert.equal(A.dayVolumeSeries(doc, 'upper-a').length, 1);
    assert.equal(A.dayVolumeSeries(doc, 'glutes-a').length, 1);
    assert.equal(A.liftSeries(doc, 'smith-hip-thrust').length, 3, 'once on Lower B, then on Glutes A and Glutes C');
    assert.ok(A.liftsOverview(doc).length >= 25);
    assert.doesNotThrow(() => A.highlights(doc, todayKey, S.allRecords(doc)));
    assert.doesNotThrow(() => A.outcomeMix(doc));
    for (const session of doc.sessions) assert.doesNotThrow(() => S.sessionSummary(doc, session));
  });

  test('a workout is compared with the one before it of the same day, never with a day of the other program', () => {
    const doc = mixed();
    for (let i = 0; i < 5; i++) runWorkout(doc, T0 + (7 + i) * DAY);
    const last = doc.sessions[doc.sessions.length - 1];
    assert.equal(last.dayId, 'glutes-a');
    const summary = S.sessionSummary(doc, last);
    assert.notEqual(summary.change, null, 'the second Glutes A has a first to be compared with');
    const firstFocus = doc.sessions[4];
    assert.equal(S.sessionSummary(doc, firstFocus).change, null, 'the first Glutes A has nothing before it');
  });
});

describe('Making a loaded document safe, with two programs', () => {
  test('a workout in progress for a day of the program not followed is dropped, and the log is kept', () => {
    const doc = following('overall');
    runWorkout(doc, T0);
    S.startSession(doc, iso(T0 + DAY));
    assert.equal(doc.activeSession.dayId, 'lower-a');
    const backup = clone(doc);
    backup.settings.profile = 'focus';
    const loaded = S.repairDoc(migrate(backup));
    assert.equal(loaded.activeSession, null);
    assert.equal(loaded.sessions.length, 1);
    assert.equal(S.nextDay(loaded).id, 'focus-upper');
  });

  test('a healthy Focus workout in progress is left exactly as it was', () => {
    const doc = following('focus');
    S.startSession(doc, iso(T0));
    S.toggleSet(doc, 0, 0, T0 + 60000);
    const copy = clone(doc);
    assert.deepEqual(S.repairDoc(migrate(clone(doc))), copy);
  });

  test('a workout in progress whose exercise names a place the day does not have is dropped', () => {
    for (const slot of ['constructor', 'length', '0', -1, 99, 1.5, null]) {
      const doc = following('focus');
      S.startSession(doc, iso(T0));
      const backup = clone(doc);
      backup.activeSession.entries[0].slot = slot;
      const loaded = S.repairDoc(migrate(backup));
      assert.equal(loaded.activeSession, null, `slot ${JSON.stringify(slot)}`);
    }
    // And one whose exercise is a name every object has, not an exercise.
    const doc = following('focus');
    S.startSession(doc, iso(T0));
    const backup = clone(doc);
    backup.activeSession.entries[0].exerciseId = 'constructor';
    assert.equal(S.repairDoc(migrate(backup)).activeSession, null);
  });

  test('a swap made under the other program is kept for when the phone goes back to it', () => {
    const doc = following('overall');
    S.swapSlot(doc, 'upper-a', 2);
    S.setProfile(doc, 'focus');
    const loaded = S.repairDoc(migrate(clone(doc)));
    assert.deepEqual(loaded.slotOverrides, { 'upper-a:2': 'db-shoulder-press' });
  });

  test('a swap that matches no day of either program is forgotten', () => {
    const doc = following('focus');
    doc.slotOverrides = { 'glutes-b:2': 'db-reverse-lunge', 'glutes-z:0': 'bench-press', 'glutes-a:0': 'bench-press' };
    assert.deepEqual(S.repairDoc(doc).slotOverrides, { 'glutes-b:2': 'db-reverse-lunge' });
  });
});
