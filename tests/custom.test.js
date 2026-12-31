// A program of the owner's own: building it, saving it, following it, changing it, and what the log keeps.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAM_LIMITS, cleanDraft, cleanPrograms, cleanSlot, defaultDoc, isProgramId, migrate } from '../model.js';
import * as S from '../session.js';
import * as A from '../analytics.js';
import { EXERCISES, PROGRAMS } from '../program.js';
import { defaultSlot } from '../exercises.js';
import { weekLevel } from '../charts.js';
import { localDateKey } from '../format.js';

const T0 = Date.parse('2027-01-04T17:00:00Z'); // a Monday, midday in the Americas
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const clone = (value) => JSON.parse(JSON.stringify(value));

const fresh = () => { const doc = defaultDoc(); doc.setupComplete = true; return doc; };

/** Build a program in the draft and save it. `days` is a list of lists of exercise ids. */
function build(doc, name, days) {
  S.startDraft(doc);
  doc.draft.name = name;
  days.forEach((ids, i) => {
    if (i > 0) assert.equal(S.draftAddDay(doc), true);
    for (const id of ids) assert.equal(S.draftAddSlot(doc, i, id), true, id);
  });
  const program = S.saveDraft(doc);
  assert.ok(program, `saved ${name}`);
  return program;
}

function runWorkout(doc, startMs) {
  S.startSession(doc, iso(startMs));
  let t = startMs;
  doc.activeSession.entries.forEach((entry, ei) => {
    entry.sets.forEach((_, si) => { t += 60000; S.toggleSet(doc, ei, si, t); });
  });
  return S.finishSession(doc, iso(t + 60000));
}

const THREE = [['bench-press', 'one-arm-db-row', 'push-up'], ['deadlift', 'goblet-squat', 'plank'], ['overhead-press', 'chin-up']];

describe('What is kept of a stored program', () => {
  test('a place in a day is an exercise the app knows, with sets, reps and rest it can work with', () => {
    assert.deepEqual(cleanSlot({ exercise: 'dip', sets: 4, lo: 5, hi: 9, rest: 105 }), { exercise: 'dip', sets: 4, lo: 5, hi: 9, rest: 105, alternate: null });
    // Anything that cannot be worked with goes back to what the exercise usually starts at.
    assert.deepEqual(cleanSlot({ exercise: 'dip', sets: 0, lo: 'x', hi: 9.5, rest: 5 }), defaultSlot('dip'));
    assert.deepEqual(cleanSlot({ exercise: 'dip', lo: 12, hi: 12 }), defaultSlot('dip'), 'a range that does not rise');
    assert.deepEqual(cleanSlot({ exercise: 'dip', lo: 14, hi: 8 }), defaultSlot('dip'), 'a range that falls');
    assert.equal(cleanSlot({ exercise: 'dip', alternate: 'push-up' }).alternate, 'push-up');
    assert.equal(cleanSlot({ exercise: 'dip', alternate: 'dip' }).alternate, null, 'not its own alternate');
    assert.equal(cleanSlot({ exercise: 'dip', alternate: 'constructor' }).alternate, null);
    for (const bad of [null, undefined, 'dip', 7, [], {}, { exercise: 'cartwheel' }, { exercise: 'constructor' }, { exercise: null }]) assert.equal(cleanSlot(bad), null, JSON.stringify(bad));
  });

  test('a program is kept only whole: an id of its own kind, a name, and days that each hold something', () => {
    const good = { id: 'my3', name: '  Push   Pull  ', days: [{ id: 'my3-1', name: ' A ', slots: [{ exercise: 'dip' }] }] };
    assert.deepEqual(cleanPrograms([good]), [{ id: 'my3', name: 'Push Pull', days: [{ id: 'my3-1', name: 'A', slots: [defaultSlot('dip')] }] }]);
    const without = (change) => { const p = clone(good); change(p); return cleanPrograms([p]); };
    assert.deepEqual(without((p) => { p.id = 'overall'; }), [], 'never the id of a built-in program');
    assert.deepEqual(without((p) => { p.id = 'my0'; }), []);
    assert.deepEqual(without((p) => { p.id = 'constructor'; }), []);
    assert.deepEqual(without((p) => { p.name = '   '; }), []);
    assert.deepEqual(without((p) => { p.days = []; }), []);
    assert.deepEqual(without((p) => { p.days[0].slots = [{ exercise: 'cartwheel' }]; }), [], 'its only day holds nothing the app knows');
    assert.deepEqual(without((p) => { p.days[0].id = 'my4-1'; }), [], 'a day of another program');
    assert.deepEqual(without((p) => { p.days[0].id = 'upper-a'; }), [], 'never the id of a built-in day');
    for (const junk of [null, undefined, 'x', 7, {}, [null, 3, 'x']]) assert.deepEqual(cleanPrograms(junk), []);
  });

  test('what it cannot use is left out and the rest is kept', () => {
    const kept = cleanPrograms([{
      id: 'my1', name: 'Mine',
      days: [
        { id: 'my1-1', slots: [{ exercise: 'dip' }, { exercise: 'from-a-newer-version' }, { exercise: 'plank', sets: 99 }] },
        { id: 'my1-1', slots: [{ exercise: 'dip' }] },
        { id: 'my1-2', name: 'x'.repeat(80), slots: [] },
        { id: 'my1-3', slots: [{ exercise: 'chin-up' }] },
      ],
    }, { id: 'my1', name: 'The same id again', days: [{ id: 'my1-9', slots: [{ exercise: 'dip' }] }] }]);
    assert.equal(kept.length, 1);
    assert.deepEqual(kept[0].days.map((day) => [day.id, day.name, day.slots.map((slot) => slot.exercise)]), [
      ['my1-1', 'Day 1', ['dip', 'plank']],
      ['my1-3', 'Day 2', ['chin-up']],
    ]);
    assert.equal(kept[0].days[0].slots[1].sets, EXERCISES.plank.plan[0]);
  });

  test('no more programs, days or exercises are kept than the app lets be made', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `my${i + 1}`, name: `P${i}`,
      days: Array.from({ length: 12 }, (_, d) => ({ id: `my${i + 1}-${d + 1}`, slots: Object.keys(EXERCISES).map((exercise) => ({ exercise })) })),
    }));
    const kept = cleanPrograms(many);
    assert.equal(kept.length, PROGRAM_LIMITS.programs);
    for (const program of kept) {
      assert.equal(program.days.length, PROGRAM_LIMITS.days);
      for (const day of program.days) assert.equal(day.slots.length, PROGRAM_LIMITS.slots);
    }
  });

  test('a draft is kept as it stands: it may have no name, and days with nothing in them', () => {
    assert.deepEqual(cleanDraft({ days: [{ slots: [] }] }), { id: null, name: '', days: [{ id: null, name: '', slots: [] }], day: 0 });
    assert.deepEqual(cleanDraft({ id: 'my2', name: 'Half done ', day: 1, days: [{ id: 'my2-1', name: 'A', slots: [{ exercise: 'dip' }] }, { id: 'nonsense', slots: [{ exercise: 'cartwheel' }] }] }), {
      id: 'my2', name: 'Half done ', day: 1,
      days: [{ id: 'my2-1', name: 'A', slots: [defaultSlot('dip')] }, { id: null, name: '', slots: [] }],
    });
    assert.equal(cleanDraft({ days: [{ slots: [] }], day: 9 }).day, 0, 'a day it does not have');
    assert.equal(cleanDraft({ days: [] }).days.length, 1, 'always a day to work on');
    for (const junk of [null, undefined, 'x', 7, [], {}, { days: 'x' }]) assert.equal(cleanDraft(junk), null);
  });

  test('ids of programs are "my" and a number, and nothing else', () => {
    for (const id of ['my1', 'my12', 'my999999']) assert.equal(isProgramId(id), true, id);
    for (const id of ['my', 'my0', 'my01', 'my1-1', 'overall', 'focus', 'constructor', '', null, 7, 'MY1', ' my1']) assert.equal(isProgramId(id), false, String(id));
  });
});

describe('Putting a program together', () => {
  test('a new draft has one empty day, and is kept in the document', () => {
    const doc = fresh();
    const draft = S.startDraft(doc);
    assert.equal(doc.draft, draft);
    assert.deepEqual(draft, { id: null, name: '', days: [{ id: null, name: '', slots: [] }], day: 0 });
    assert.deepEqual(migrate(clone(doc)).draft, draft, 'it is still there after the app is closed and opened');
  });

  test('exercises go in one at a time, in order, each once to a day, at what it usually starts at', () => {
    const doc = fresh();
    S.startDraft(doc);
    assert.equal(S.draftAddSlot(doc, 0, 'bench-press'), true);
    assert.equal(S.draftAddSlot(doc, 0, 'cable-fly'), true);
    assert.equal(S.draftAddSlot(doc, 0, 'bench-press'), false, 'a day holds a lift once');
    assert.equal(S.draftAddSlot(doc, 0, 'cartwheel'), false);
    assert.equal(S.draftAddSlot(doc, 4, 'dip'), false, 'no such day');
    assert.deepEqual(doc.draft.days[0].slots, [defaultSlot('bench-press'), defaultSlot('cable-fly')]);
    assert.equal(S.draftHas(doc, 0, 'cable-fly'), true);
    assert.equal(S.draftHas(doc, 0, 'dip'), false);
    assert.equal(S.draftRemoveSlot(doc, 0, 'bench-press'), true);
    assert.equal(S.draftRemoveSlot(doc, 0, 'bench-press'), false);
    assert.deepEqual(doc.draft.days[0].slots.map((slot) => slot.exercise), ['cable-fly']);
  });

  test('a day holds no more than the app lets it', () => {
    const doc = fresh();
    S.startDraft(doc);
    const ids = Object.keys(EXERCISES);
    for (let i = 0; i < PROGRAM_LIMITS.slots; i++) assert.equal(S.draftAddSlot(doc, 0, ids[i]), true);
    assert.equal(S.draftAddSlot(doc, 0, ids[PROGRAM_LIMITS.slots]), false);
    assert.equal(doc.draft.days[0].slots.length, PROGRAM_LIMITS.slots);
  });

  test('an exercise can be moved up and down its day', () => {
    const doc = fresh();
    S.startDraft(doc);
    for (const id of ['dip', 'push-up', 'plank']) S.draftAddSlot(doc, 0, id);
    const order = () => doc.draft.days[0].slots.map((slot) => slot.exercise);
    assert.equal(S.draftMoveSlot(doc, 0, 2, 0), true);
    assert.deepEqual(order(), ['plank', 'dip', 'push-up']);
    assert.equal(S.draftMoveSlot(doc, 0, 0, 1), true);
    assert.deepEqual(order(), ['dip', 'plank', 'push-up']);
    for (const [from, to] of [[0, -1], [2, 3], [1, 1], [7, 0]]) assert.equal(S.draftMoveSlot(doc, 0, from, to), false, `${from} to ${to}`);
    assert.deepEqual(order(), ['dip', 'plank', 'push-up']);
  });

  test('sets, reps and rest can be changed, within what the engine can work with', () => {
    const doc = fresh();
    S.startDraft(doc);
    S.draftAddSlot(doc, 0, 'bench-press');
    assert.equal(S.draftSetSlot(doc, 0, 0, { sets: 5, lo: 3, hi: 6, rest: 180 }), true);
    assert.deepEqual(doc.draft.days[0].slots[0], { exercise: 'bench-press', sets: 5, lo: 3, hi: 6, rest: 180, alternate: null });
    const before = clone(doc.draft);
    for (const change of [{ sets: 0 }, { sets: 9 }, { sets: 2.5 }, { lo: 6 }, { lo: 7 }, { hi: 3 }, { hi: 61 }, { rest: 10 }, { rest: 601 }, { rest: '90' }]) {
      assert.equal(S.draftSetSlot(doc, 0, 0, change), false, JSON.stringify(change));
    }
    assert.deepEqual(doc.draft, before, 'a change that is refused changes nothing');
    assert.equal(S.draftSetSlot(doc, 0, 0, { exercise: 'dip', alternate: 'dip' }), true);
    assert.equal(doc.draft.days[0].slots[0].exercise, 'bench-press', 'the exercise itself is not changed this way');
    assert.equal(S.draftSetSlot(doc, 0, 3, { sets: 2 }), false);
  });

  test('days are added up to seven and removed down to one', () => {
    const doc = fresh();
    S.startDraft(doc);
    for (let i = 1; i < PROGRAM_LIMITS.days; i++) {
      assert.equal(S.draftAddDay(doc), true);
      assert.equal(doc.draft.day, i, 'the new day is the one worked on');
    }
    assert.equal(S.draftAddDay(doc), false);
    assert.equal(doc.draft.days.length, 7);
    S.draftAddSlot(doc, 2, 'dip');
    doc.draft.day = 6;
    assert.equal(S.draftRemoveDay(doc, 0), true);
    assert.equal(doc.draft.day, 5, 'still on the same day, which is now one place earlier');
    assert.equal(S.draftHas(doc, 1, 'dip'), true);
    while (doc.draft.days.length > 1) assert.equal(S.draftRemoveDay(doc, 0), true);
    assert.equal(S.draftRemoveDay(doc, 0), false, 'the last day stays');
    assert.equal(doc.draft.day, 0);
  });

  test('it cannot be saved without a name, or with a day that holds nothing', () => {
    const doc = fresh();
    assert.deepEqual(S.draftProblem(doc), { why: 'none' });
    S.startDraft(doc);
    assert.deepEqual(S.draftProblem(doc), { why: 'name' });
    doc.draft.name = '   ';
    assert.deepEqual(S.draftProblem(doc), { why: 'name' });
    doc.draft.name = 'Mine';
    assert.deepEqual(S.draftProblem(doc), { why: 'empty', day: 0 });
    S.draftAddSlot(doc, 0, 'dip');
    S.draftAddDay(doc);
    assert.deepEqual(S.draftProblem(doc), { why: 'empty', day: 1 });
    assert.equal(S.saveDraft(doc), null);
    assert.deepEqual(doc.programs, []);
    S.draftAddSlot(doc, 1, 'chin-up');
    assert.equal(S.draftProblem(doc), null);
  });

  test('a copy of a built-in program starts with its days, sets, reps and alternates', () => {
    const doc = fresh();
    const draft = S.startDraft(doc, { copyOf: 'focus' });
    assert.equal(draft.name, 'My Focus');
    assert.equal(draft.id, null);
    assert.deepEqual(draft.days.map((day) => day.name), PROGRAMS.focus.days.map((day) => day.name));
    assert.deepEqual(draft.days.map((day) => day.slots), PROGRAMS.focus.days.map((day) => day.slots.map((slot) => ({ ...slot }))));
    assert.ok(draft.days.every((day) => day.id === null), 'its days are new days');
    // Changing the copy leaves the program it came from as it was.
    draft.days[0].slots[0].sets = 5;
    assert.equal(PROGRAMS.focus.days[0].slots[0].sets, 3);
    assert.equal(S.startDraft(doc, { copyOf: 'nothing' }), null);
  });
});

describe('Saving a program', () => {
  test('gives it an id and each day an id, tidies the names, and clears the draft', () => {
    const doc = fresh();
    S.startDraft(doc);
    doc.draft.name = '  Three   days ';
    doc.draft.days[0].name = '  Push ';
    S.draftAddSlot(doc, 0, 'bench-press');
    S.draftAddDay(doc);
    S.draftAddSlot(doc, 1, 'deadlift');
    const program = S.saveDraft(doc);
    assert.deepEqual(program, {
      id: 'my1', name: 'Three days',
      days: [{ id: 'my1-1', name: 'Push', slots: [defaultSlot('bench-press')] }, { id: 'my1-2', name: 'Day 2', slots: [defaultSlot('deadlift')] }],
    });
    assert.deepEqual(doc.programs, [program]);
    assert.equal(doc.draft, null);
    assert.equal(doc.settings.profile, 'overall', 'saving a program does not start following it');
    assert.deepEqual(migrate(clone(doc)).programs, [program], 'it is in the stored document');
  });

  test('what the screens are told about it: its days with what they train, and a week as long as it has days', () => {
    const doc = fresh();
    const program = build(doc, 'Three', THREE);
    const shown = S.programsOf(doc);
    assert.deepEqual(shown.map((p) => p.id), ['overall', 'focus', 'my1']);
    const mine = shown[2];
    assert.equal(mine.custom, true);
    assert.equal(mine.name, 'Three');
    assert.equal(mine.eyebrow, 'Three days, your own');
    assert.deepEqual(mine.days.map((day) => day.focus), ['Chest, back', 'Glutes and hamstrings, quads, core', 'Shoulders, back']);
    assert.equal(S.programsOf(doc)[2], mine, 'the same object each time it is asked for');
    assert.equal(S.customProgram(doc, 'my1'), program);
    assert.equal(S.customProgram(doc, 'overall'), null);
    assert.equal(S.dayById(doc, 'my1-2').name, 'Day 2');
    assert.equal(S.dayById(doc, 'upper-a').name, 'Upper A');
    assert.equal(S.dayById(doc, 'my9-1'), null);
    assert.equal(S.dayById(doc, 'constructor'), null);
    assert.equal(S.focusOf([]), 'No exercises yet');
  });

  test('a second program gets the next number, and never a number the log has used', () => {
    const doc = fresh();
    build(doc, 'One', [['dip']]);
    const two = build(doc, 'Two', [['chin-up'], ['plank']]);
    assert.equal(two.id, 'my2');
    S.setProfile(doc, 'my2');
    runWorkout(doc, T0);
    runWorkout(doc, T0 + DAY);
    S.setProfile(doc, 'overall');
    assert.equal(S.deleteProgram(doc, 'my2'), true);
    // The workouts of the program that is gone are still in the log under its days' ids: a new program must not be taken for it.
    const three = build(doc, 'Three', [['dip']]);
    assert.equal(three.id, 'my3');
    assert.equal(S.completionsOf(doc, three.days[0].id), 0);
  });

  test('changing a program keeps the days that were kept, with their ids, and gives a new day an id the log has not used', () => {
    const doc = fresh();
    const program = build(doc, 'Mine', [['bench-press'], ['deadlift'], ['chin-up']]);
    S.setProfile(doc, program.id);
    for (let i = 0; i < 3; i++) runWorkout(doc, T0 + i * DAY);
    assert.deepEqual(doc.sessions.map((s) => s.dayId), ['my1-1', 'my1-2', 'my1-3']);

    S.startDraft(doc, { editing: 'my1' });
    assert.equal(doc.draft.id, 'my1');
    assert.equal(S.draftRemoveDay(doc, 2), true);
    S.draftAddDay(doc);
    S.draftAddSlot(doc, 2, 'plank');
    doc.draft.days[0].name = 'Press';
    const saved = S.saveDraft(doc);
    assert.deepEqual(saved.days.map((day) => day.id), ['my1-1', 'my1-2', 'my1-4'], 'the third day was logged, so its id is not given to the new one');
    assert.equal(doc.programs.length, 1);
    assert.equal(S.completionsOf(doc, 'my1-1'), 1, 'a day that was kept keeps its history');
    assert.equal(S.dayNameOf(doc, doc.sessions[0]), 'Day 1', 'a logged workout keeps the name its day had');
    assert.equal(S.dayNameOf(doc, doc.sessions[2]), 'Day 3', 'even when the day is gone');
    assert.equal(S.dayById(doc, 'my1-3'), null);
  });

  test('changing the program that is followed keeps the next workout next', () => {
    const doc = fresh();
    build(doc, 'Mine', [['bench-press'], ['deadlift'], ['chin-up']]);
    S.setProfile(doc, 'my1');
    runWorkout(doc, T0);
    assert.equal(S.nextDay(doc).id, 'my1-2');
    // Put a new day first: the day that was next is now third, and is still next.
    S.startDraft(doc, { editing: 'my1' });
    S.draftAddDay(doc);
    S.draftAddSlot(doc, 3, 'plank');
    const [added] = doc.draft.days.splice(3, 1);
    doc.draft.days.unshift(added);
    S.saveDraft(doc);
    assert.deepEqual(S.daysOf(doc).map((day) => day.id), ['my1-4', 'my1-1', 'my1-2', 'my1-3']);
    assert.equal(S.nextDay(doc).id, 'my1-2');
    // Remove the day that was next: the place in the order is kept, and is within the days there are.
    S.startDraft(doc, { editing: 'my1' });
    S.draftRemoveDay(doc, 2);
    S.draftRemoveDay(doc, 2);
    S.saveDraft(doc);
    assert.deepEqual(S.daysOf(doc).map((day) => day.id), ['my1-4', 'my1-1']);
    assert.ok(['my1-4', 'my1-1'].includes(S.nextDay(doc).id));
    assert.ok(doc.rotationIndex >= 0 && doc.rotationIndex < 2);
  });

  test('the program of a workout in progress cannot be saved over; another one can', () => {
    const doc = fresh();
    build(doc, 'Mine', [['bench-press'], ['deadlift']]);
    build(doc, 'Other', [['dip']]);
    S.setProfile(doc, 'my1');
    S.startSession(doc, iso(T0));
    S.startDraft(doc, { editing: 'my1' });
    S.draftAddSlot(doc, 0, 'dip');
    assert.deepEqual(S.draftProblem(doc), { why: 'busy' });
    assert.equal(S.saveDraft(doc), null);
    assert.equal(doc.programs[0].days[0].slots.length, 1);
    S.startDraft(doc, { editing: 'my2' });
    S.draftAddSlot(doc, 0, 'plank');
    assert.equal(S.draftProblem(doc), null);
    assert.ok(S.saveDraft(doc));
    assert.equal(doc.activeSession.dayId, 'my1-1', 'the workout is untouched');
  });

  test('the phone keeps twelve programs and no more', () => {
    const doc = fresh();
    for (let i = 0; i < PROGRAM_LIMITS.programs; i++) build(doc, `P${i}`, [['dip']]);
    S.startDraft(doc);
    doc.draft.name = 'One too many';
    S.draftAddSlot(doc, 0, 'dip');
    assert.deepEqual(S.draftProblem(doc), { why: 'full' });
    assert.equal(S.saveDraft(doc), null);
    // One of those already there can still be changed.
    S.startDraft(doc, { editing: 'my3' });
    assert.equal(S.draftProblem(doc), null);
  });

  test('a swap made on a day of a program is dropped when the program is saved again, since places may have moved', () => {
    const doc = fresh();
    S.startDraft(doc, { copyOf: 'overall' });
    const program = S.saveDraft(doc);
    assert.equal(program.name, 'My Overall');
    assert.equal(S.swapSlot(doc, program.days[0].id, 0), true);
    S.swapSlot(doc, 'upper-a', 2);
    assert.deepEqual(Object.keys(doc.slotOverrides).sort(), ['my1-1:0', 'upper-a:2']);
    S.startDraft(doc, { editing: 'my1' });
    S.draftMoveSlot(doc, 0, 0, 3);
    S.saveDraft(doc);
    assert.deepEqual(Object.keys(doc.slotOverrides), ['upper-a:2'], 'the swap on a built-in day is not touched');
  });
});

describe('Following a program of one\u2019s own', () => {
  test('it is followed like any other: the rotation runs through its days, and the week is as long as it has days', () => {
    const doc = fresh();
    build(doc, 'Three', THREE);
    assert.equal(S.setProfile(doc, 'my1'), true);
    assert.equal(doc.settings.profile, 'my1');
    assert.equal(S.programOf(doc).name, 'Three');
    assert.equal(S.weeklyTarget(doc), 3);
    const seen = [];
    for (let i = 0; i < 7; i++) seen.push(runWorkout(doc, T0 + i * DAY).dayId);
    assert.deepEqual(seen, ['my1-1', 'my1-2', 'my1-3', 'my1-1', 'my1-2', 'my1-3', 'my1-1']);
    const week = S.weekOverview(doc, T0 + 2 * DAY);
    assert.equal(week.target, 3);
    assert.equal(week.streak, 1, 'three sessions fill a week of a three-day program');
    assert.equal(S.weeklyTarget(defaultDoc()), 4, 'the built-in programs keep the four of the brief');
  });

  test('a program that does not exist is not followed', () => {
    const doc = fresh();
    build(doc, 'One', [['dip']]);
    for (const id of ['my2', 'my', 'my1-1', 'constructor', null]) assert.equal(S.setProfile(doc, id), false, String(id));
    assert.equal(doc.settings.profile, 'overall');
  });

  test('every day is planned, started and finished, with the name of the day written into the log', () => {
    const doc = fresh();
    doc.settings.easeIn = false;
    build(doc, 'Three', THREE);
    S.setProfile(doc, 'my1');
    THREE.forEach((ids, i) => {
      const session = runWorkout(doc, T0 + i * DAY);
      assert.equal(session.dayName, `Day ${i + 1}`);
      assert.deepEqual(session.entries.map((e) => e.exerciseId), ids);
      assert.deepEqual(session.entries.map((e) => e.sets.length), ids.map((id) => EXERCISES[id].plan[0]));
      for (const entry of session.entries) {
        const bodyweight = EXERCISES[entry.exerciseId].load === 'bodyweight';
        for (const set of entry.sets) assert.ok(bodyweight ? set.weight === 0 : set.weight > 0, entry.exerciseId);
      }
    });
    // The first lift of a day gets warm-ups once it has a target, as in any program.
    doc.exercises['bench-press'] = { target: 135, misses: 0 };
    const active = S.startSession(doc, iso(T0 + 7 * DAY));
    assert.equal(active.dayName, 'Day 1');
    assert.deepEqual(active.entries[0].warmups.map((w) => `${w.weight}x${w.reps}`), ['45x10', '65x5', '105x3']);
    assert.deepEqual(S.entryView(doc, active.entries[0]).alternate, null, 'a place with no alternate has nothing to swap to');
  });

  test('ease-in holds its three-set lifts to two sets for the first two times through each day', () => {
    const doc = fresh();
    build(doc, 'Two', [['bench-press', 'triceps-pushdown'], ['deadlift']]);
    S.setProfile(doc, 'my1');
    const sets = () => S.planDay(doc, S.nextDay(doc)).map((p) => p.prescribed.sets);
    assert.deepEqual(sets(), [2, 2]);
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + i * DAY);
    assert.deepEqual(sets(), [3, 2]);
  });

  test('the sets planned for the week, the day shown first and the estimate are those of the program followed', () => {
    const doc = fresh();
    doc.settings.easeIn = false;
    build(doc, 'Three', THREE);
    S.setProfile(doc, 'my1');
    assert.deepEqual(S.weeklyGroupSets(doc, localDateKey(T0)).planned, { Chest: 6, Back: 6, 'Hamstrings and glutes': 3, Quads: 3, Core: 3, Shoulders: 3 });
    assert.equal(A.latestDayId(doc), 'my1-1');
    runWorkout(doc, T0);
    runWorkout(doc, T0 + DAY);
    assert.equal(A.latestDayId(doc), 'my1-2');
    assert.equal(S.inProgram(doc, 'my1-3'), true);
    assert.equal(S.inProgram(doc, 'upper-a'), false);
    for (const day of S.daysOf(doc)) assert.ok(S.dayEstimateMinutes(doc, day) >= 10, day.name);
  });

  test('a lift that is also in a built-in program keeps its one record of weights', () => {
    const doc = fresh();
    for (let i = 0; i < 4; i++) runWorkout(doc, T0 + i * DAY);
    const bench = doc.exercises['bench-press'].target;
    assert.ok(bench > 0);
    build(doc, 'Mine', [['bench-press', 'dip']]);
    S.setProfile(doc, 'my1');
    assert.equal(S.planSlot(doc, S.nextDay(doc), 0).target, bench);
    assert.equal(doc.sessions.length, 4, 'the log is kept');
  });

  test('the habit is measured against the week of the program followed', () => {
    const doc = fresh();
    build(doc, 'Two', [['dip'], ['chin-up']]);
    S.setProfile(doc, 'my1');
    // Two sessions in each of two whole weeks, then look from the week after.
    for (const day of [0, 2, 7, 9]) runWorkout(doc, T0 + day * DAY);
    const today = localDateKey(T0 + 15 * DAY);
    const habit = A.consistency(doc, today);
    assert.deepEqual([habit.weeks, habit.kept, habit.planned, habit.streak], [2, 4, 4, 2]);
    const kept = A.highlights(doc, today, S.allRecords(doc)).find((item) => item.kind === 'habit');
    assert.deepEqual([kept.kept, kept.planned], [4, 4]);
    // Measured as a four-day program the same log would be half kept.
    S.setProfile(doc, 'overall');
    assert.deepEqual([A.consistency(doc, today).kept, A.consistency(doc, today).planned], [4, 8]);
  });
});

describe('Removing a program', () => {
  test('the one that is followed stays; another goes, and its workouts stay in the log under the names they had', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip', 'chin-up'], ['plank']]);
    S.setProfile(doc, 'my1');
    runWorkout(doc, T0);
    runWorkout(doc, T0 + DAY);
    assert.equal(S.deleteProgram(doc, 'my1'), false, 'not while it is followed');
    S.setProfile(doc, 'overall');
    runWorkout(doc, T0 + 2 * DAY);
    assert.equal(S.deleteProgram(doc, 'my1'), true);
    assert.deepEqual(doc.programs, []);
    assert.equal(S.deleteProgram(doc, 'my1'), false);
    assert.equal(S.deleteProgram(doc, 'overall'), false, 'a built-in program is not one of the owner\u2019s to remove');
    assert.equal(doc.sessions.length, 3);
    assert.deepEqual(doc.sessions.map((s) => S.dayNameOf(doc, s)), ['Day 1', 'Day 2', 'Upper A']);
    // Every figure is still worked out, and the lifts of the program that is gone keep their history.
    const logged = S.loggedExercises(doc);
    for (const id of ['dip', 'chin-up', 'plank']) assert.ok(logged.includes(id), id);
    assert.ok(logged.indexOf('bench-press') < logged.indexOf('dip'), 'the lifts of the program followed come first');
    assert.equal(A.liftSeries(doc, 'dip').length, 1);
    assert.doesNotThrow(() => A.highlights(doc, localDateKey(T0 + 9 * DAY), S.allRecords(doc)));
    for (const session of doc.sessions) assert.doesNotThrow(() => S.sessionSummary(doc, session));
    const restored = S.repairDoc(migrate(clone(doc)));
    assert.deepEqual(restored, doc);
  });

  test('a draft of the program that is removed goes with it', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip']]);
    S.startDraft(doc, { editing: 'my1' });
    assert.equal(S.deleteProgram(doc, 'my1'), true);
    assert.equal(doc.draft, null);
  });

  test('a workout from before day names were written down is still named, from the program', () => {
    const doc = fresh();
    runWorkout(doc, T0);
    delete doc.sessions[0].dayName;
    assert.equal(S.dayNameOf(doc, doc.sessions[0]), 'Upper A');
    assert.equal(S.dayNameOf(doc, { dayId: 'my7-3' }), 'Workout', 'and one that nothing is known about is just a workout');
  });
});

describe('A stored document with programs of one\u2019s own', () => {
  test('goes through a backup and a restore unchanged, in the middle of a workout', () => {
    const doc = fresh();
    build(doc, 'Three', THREE);
    S.setProfile(doc, 'my1');
    runWorkout(doc, T0);
    S.startSession(doc, iso(T0 + DAY));
    S.toggleSet(doc, 0, 0, T0 + DAY + 60000);
    S.startDraft(doc, { copyOf: 'my1' });
    assert.equal(doc.draft.name, 'Three 2');
    const restored = S.repairDoc(migrate(clone(doc)));
    assert.deepEqual(restored, doc);
    assert.equal(S.nextDay(restored).id, 'my1-2');
  });

  test('a document from before there were any is given none, and follows what it followed', () => {
    const now = defaultDoc();
    const old = clone(now);
    delete old.programs;
    delete old.draft;
    assert.deepEqual(migrate(old), now);
    const loaded = S.repairDoc(clone(old));
    assert.deepEqual(loaded.programs, []);
    assert.equal(loaded.draft, null);
  });

  test('a phone that follows a program it does not have goes back to Overall', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip']]);
    S.setProfile(doc, 'my1');
    const backup = clone(doc);
    backup.programs = [];
    const loaded = S.repairDoc(migrate(backup));
    assert.equal(loaded.settings.profile, 'overall');
    assert.equal(S.nextDay(loaded).id, 'upper-a');
    // The same when the program it follows is there but holds nothing this version knows.
    const newer = clone(doc);
    newer.programs[0].days[0].slots = [{ exercise: 'from-a-newer-version', sets: 3, lo: 8, hi: 12, rest: 90 }];
    assert.equal(migrate(newer).settings.profile, 'overall');
  });

  test('a workout in progress on a day that has since lost its place is dropped, and the log is kept', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip', 'chin-up', 'plank']]);
    S.setProfile(doc, 'my1');
    runWorkout(doc, T0);
    S.startSession(doc, iso(T0 + DAY));
    const backup = clone(doc);
    backup.programs[0].days[0].slots.pop();
    const loaded = S.repairDoc(migrate(backup));
    assert.equal(loaded.activeSession, null, 'its third exercise has no place in the day any more');
    assert.equal(loaded.sessions.length, 1);
  });

  test('a draft of a program that is gone becomes a draft of a new one', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip']]);
    S.startDraft(doc, { editing: 'my1' });
    const backup = clone(doc);
    backup.programs = [];
    const loaded = migrate(backup);
    assert.equal(loaded.draft.id, null);
    assert.equal(loaded.draft.name, 'Mine');
    assert.ok(S.saveDraft(loaded));
  });
});

describe('How full a week was, whatever the length of the week', () => {
  test('a week of four sessions has a shade for each number, as it always had', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((n) => weekLevel(n, 4)), [0, 1, 2, 3, 4, 4, 4]);
  });

  test('a shorter or longer week uses the same five shades: none, some, all', () => {
    assert.deepEqual([0, 1, 2].map((n) => weekLevel(n, 1)), [0, 4, 4]);
    assert.deepEqual([0, 1, 2, 3].map((n) => weekLevel(n, 2)), [0, 2, 4, 4]);
    assert.deepEqual([0, 1, 2, 3].map((n) => weekLevel(n, 3)), [0, 1, 3, 4]);
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((n) => weekLevel(n, 7)), [0, 1, 1, 2, 2, 3, 3, 4]);
    for (let target = 1; target <= 7; target++) {
      for (let n = 1; n < target; n++) assert.ok(weekLevel(n, target) >= 1 && weekLevel(n, target) <= 3, `${n} of ${target} is some, never none or all`);
    }
    for (const junk of [-1, NaN, undefined]) assert.equal(weekLevel(junk, 4), 0);
  });
});

describe('What an independent review found, and what now holds', () => {
  test('a day holds a lift once, also by way of an alternate', () => {
    const doc = fresh();
    S.startDraft(doc, { copyOf: 'overall' });
    const upperA = doc.draft.days[0];
    const row = upperA.slots.find((slot) => slot.exercise === 'seated-cable-row');
    assert.equal(row.alternate, 'landmine-row');
    // Added in its own right, it stops being the row's alternate: swapped in, it would have been in the day twice.
    assert.equal(S.draftAddSlot(doc, 0, 'landmine-row'), true);
    assert.equal(row.alternate, null);
    assert.equal(upperA.slots.filter((slot) => slot.exercise === 'landmine-row' || slot.alternate === 'landmine-row').length, 1);
    const program = S.saveDraft(doc);
    for (const day of program.days) {
      const lifts = day.slots.flatMap((slot) => [slot.exercise, slot.alternate]).filter(Boolean);
      assert.equal(new Set(lifts).size, lifts.length, `${day.name}: every lift and alternate once`);
    }
  });

  test('a stored day with a lift twice, or an alternate that is already in the day, is put right when it is read', () => {
    const [program] = cleanPrograms([{
      id: 'my1', name: 'Hand-edited',
      days: [{
        id: 'my1-1',
        slots: [
          { exercise: 'bench-press', alternate: 'lat-pulldown' },
          { exercise: 'lat-pulldown', alternate: 'pull-up' },
          { exercise: 'bench-press', sets: 5 },
          { exercise: 'chin-up', alternate: 'pull-up' },
        ],
      }],
    }]);
    assert.deepEqual(program.days[0].slots.map((slot) => [slot.exercise, slot.alternate]), [
      ['bench-press', null], // its alternate is one of the day's own lifts
      ['lat-pulldown', 'pull-up'],
      ['chin-up', null], // the pull-up is already another lift's alternate
    ]);
    assert.equal(cleanDraft({ days: [{ slots: [{ exercise: 'dip' }, { exercise: 'dip' }] }] }).days[0].slots.length, 1);
  });

  test('two days of a draft cannot claim one id, and a day of another program cannot claim any', () => {
    const draft = cleanDraft({
      id: 'my1',
      days: [
        { id: 'my1-1', slots: [{ exercise: 'dip' }] },
        { id: 'my1-1', slots: [{ exercise: 'chin-up' }, { exercise: 'plank' }] },
        { id: 'my2-1', slots: [{ exercise: 'push-up' }] },
        { id: 'upper-a', slots: [{ exercise: 'bench-press' }] },
      ],
    });
    assert.deepEqual(draft.days.map((day) => day.id), ['my1-1', null, null, null]);
    assert.deepEqual(cleanDraft({ id: null, days: [{ id: 'my1-1', slots: [] }] }).days.map((day) => day.id), [null], 'a new program has no days of its own yet');

    // And should two days of a draft carry one id all the same, saving gives it to one of them only.
    const doc = fresh();
    build(doc, 'Mine', [['dip'], ['chin-up']]);
    S.setProfile(doc, 'my1');
    S.startDraft(doc, { editing: 'my1' });
    doc.draft.days[1].id = 'my1-1';
    const saved = S.saveDraft(doc);
    assert.deepEqual(saved.days.map((day) => day.id), ['my1-1', 'my1-3']);
    // Every day can be started: none is taken for another.
    for (let i = 0; i < 4; i++) assert.ok(runWorkout(doc, T0 + i * DAY));
  });

  test('ids stay ids, however large the numbers the log holds', () => {
    const doc = fresh();
    runWorkout(doc, T0);
    doc.sessions[0].dayId = 'my999999-1';
    doc.sessions.push({ ...clone(doc.sessions[0]), id: 'x', dayId: 'my1000000-7' });
    const program = build(doc, 'After a strange log', [['dip'], ['chin-up']]);
    assert.equal(isProgramId(program.id), true, program.id);
    assert.notEqual(program.id, 'my999999', 'not the program those workouts were logged under');
    assert.deepEqual(migrate(clone(doc)).programs, [program], 'it is still there the next time the app starts');
    assert.equal(S.setProfile(doc, program.id), true);

    // The same for the days of a program.
    const other = fresh();
    build(other, 'Mine', [['dip']]);
    runWorkout(other, T0);
    other.sessions[0].dayId = 'my1-999999';
    S.startDraft(other, { editing: 'my1' });
    S.draftAddDay(other);
    S.draftAddSlot(other, 1, 'plank');
    const saved = S.saveDraft(other);
    assert.deepEqual(saved.days.map((day) => day.id), ['my1-1', 'my1-2']);
    assert.deepEqual(migrate(clone(other)).programs, [saved]);
  });

  test('a draft is dropped without a word only when nothing of the owner\u2019s is in it', () => {
    const doc = fresh();
    assert.equal(S.draftChanged(doc), false, 'no draft');
    S.startDraft(doc);
    assert.equal(S.draftChanged(doc), false, 'one empty, unnamed day');
    doc.draft.days[0].name = 'Legs';
    assert.equal(S.draftChanged(doc), true, 'a day was named');
    doc.draft.days[0].name = '';
    S.draftAddDay(doc);
    assert.equal(S.draftChanged(doc), true, 'a day was added');
    S.draftRemoveDay(doc, 1);
    doc.draft.name = ' ';
    assert.equal(S.draftChanged(doc), false, 'a name of spaces is no name');
    doc.draft.name = 'Mine';
    assert.equal(S.draftChanged(doc), true);
    S.discardDraft(doc);
    assert.equal(doc.draft, null);

    // A copy that was not touched can be made again in a tap. One that was is work.
    for (const id of ['overall', 'focus']) {
      S.startDraft(doc, { copyOf: id });
      assert.equal(S.draftChanged(doc), false, `an untouched copy of ${id}`);
      doc.draft.days[0].slots[0].sets = 4;
      assert.equal(S.draftChanged(doc), true);
    }
    build(doc, 'Own', [['dip'], ['plank']]);
    S.startDraft(doc, { copyOf: 'my1' });
    assert.equal(S.draftChanged(doc), false, 'an untouched copy of one\u2019s own');
    S.draftRemoveDay(doc, 1);
    assert.equal(S.draftChanged(doc), true);

    // One of the owner's programs, opened to be changed: unchanged until something is.
    S.startDraft(doc, { editing: 'my1' });
    assert.equal(S.draftChanged(doc), false);
    S.draftMoveSlot(doc, 0, 0, 0);
    assert.equal(S.draftChanged(doc), false);
    doc.draft.days[1].name = 'Core';
    assert.equal(S.draftChanged(doc), true);
    doc.draft.days[1].name = 'Day 2';
    assert.equal(S.draftChanged(doc), false, 'put back as it was');
    S.draftSetSlot(doc, 0, 0, { rest: 135 });
    assert.equal(S.draftChanged(doc), true);
  });

  test('no two days of a program read the same, named or not', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip'], ['chin-up'], ['plank']]);
    S.startDraft(doc, { editing: 'my1' });
    // The middle day goes, and a new one is added with no name: it cannot be a second "Day 3".
    S.draftRemoveDay(doc, 1);
    S.draftAddDay(doc);
    S.draftAddSlot(doc, 2, 'push-up');
    assert.deepEqual(S.draftDayNames(doc.draft), ['Day 1', 'Day 3', 'Day 4']);
    assert.deepEqual(S.saveDraft(doc).days.map((day) => [day.id, day.name]), [['my1-1', 'Day 1'], ['my1-3', 'Day 3'], ['my1-4', 'Day 4']]);
    assert.deepEqual(S.draftDayNames({ days: [{ name: 'Day 2' }, { name: '' }, { name: ' Push ' }, { name: '' }] }), ['Day 2', 'Day 3', 'Push', 'Day 4']);
  });

  test('when the day that was next is removed, the place in the order is kept', () => {
    const doc = fresh();
    build(doc, 'Mine', [['dip'], ['chin-up'], ['plank'], ['push-up']]);
    S.setProfile(doc, 'my1');
    for (let i = 0; i < 2; i++) runWorkout(doc, T0 + i * DAY);
    assert.equal(S.nextDay(doc).id, 'my1-3');
    S.startDraft(doc, { editing: 'my1' });
    S.draftRemoveDay(doc, 2);
    S.saveDraft(doc);
    assert.equal(doc.rotationIndex, 2);
    assert.equal(S.nextDay(doc).id, 'my1-4', 'the day that has taken the third place');
    S.startDraft(doc, { editing: 'my1' });
    S.draftRemoveDay(doc, 2);
    S.saveDraft(doc);
    assert.equal(S.nextDay(doc).id, 'my1-1', 'past the end, it comes round to the first');
  });

  test('of more days than a week holds, the first seven that can be used are kept', () => {
    const days = Array.from({ length: 9 }, (_, i) => ({ id: `my1-${i + 1}`, slots: [{ exercise: i === 0 ? 'from-a-newer-version' : 'dip' }] }));
    const [program] = cleanPrograms([{ id: 'my1', name: 'Long', days }]);
    assert.deepEqual(program.days.map((day) => day.id), ['my1-2', 'my1-3', 'my1-4', 'my1-5', 'my1-6', 'my1-7', 'my1-8']);
  });
});
