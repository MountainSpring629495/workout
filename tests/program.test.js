// The program data: Overall must match section 8 of the brief, and Focus must keep to the same rules.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALL_DAYS, DAYS, DEFAULT_PROFILE, EXERCISES, GROUPS, PROFILES, PROGRAMS, ROTATION, dayById, isProfile, programFor } from '../program.js';
import { cuesMarkdown } from '../tools/list-cues.mjs';

const LOADS = ['barbell', 'smith', 'landmine', 'cable', 'dumbbell', 'bodyweight'];

const setsByGroup = (days) => {
  const byGroup = {};
  for (const day of days) {
    for (const slot of day.slots) {
      const group = EXERCISES[slot.exercise].group;
      byGroup[group] = (byGroup[group] || 0) + slot.sets;
    }
  }
  return byGroup;
};

describe('The program of the brief (Overall)', () => {
  test('Overall is the program a phone follows unless it says otherwise', () => {
    assert.equal(DEFAULT_PROFILE, 'overall');
    assert.equal(PROGRAMS.overall.days, DAYS);
    assert.equal(programFor({}).id, 'overall');
    assert.equal(programFor(undefined).id, 'overall');
    assert.equal(programFor({ profile: 'something else' }).id, 'overall');
    assert.equal(programFor({ profile: 'focus' }).id, 'focus');
    assert.equal(isProfile('focus'), true);
    assert.equal(isProfile('toString'), false);
    assert.equal(isProfile(null), false);
  });

  test('rotation is Upper A, Lower A, Upper B, Lower B', () => {
    assert.deepEqual(ROTATION, ['upper-a', 'lower-a', 'upper-b', 'lower-b']);
  });

  test('working sets per day: 16, 14, 17, 15', () => {
    assert.deepEqual(DAYS.map((d) => d.slots.reduce((n, s) => n + s.sets, 0)), [16, 14, 17, 15]);
  });

  test('weekly working sets by primary group total 62', () => {
    const byGroup = {};
    for (const day of DAYS) {
      for (const slot of day.slots) {
        const group = EXERCISES[slot.exercise].group;
        byGroup[group] = (byGroup[group] || 0) + slot.sets;
      }
    }
    assert.deepEqual(byGroup, {
      Chest: 6, Back: 12, Shoulders: 7, Arms: 8, Quads: 8, 'Hamstrings and glutes': 9, Calves: 6, Core: 6,
    });
    assert.equal(Object.values(byGroup).reduce((a, b) => a + b, 0), 62);
  });

  test('every slot points at real exercises', () => {
    for (const day of DAYS) {
      for (const slot of day.slots) {
        assert.ok(EXERCISES[slot.exercise], `${day.id}: ${slot.exercise}`);
        if (slot.alternate) assert.ok(EXERCISES[slot.alternate], `${day.id}: ${slot.alternate}`);
        assert.ok(slot.lo < slot.hi && slot.sets >= 2 && slot.rest >= 60);
      }
    }
  });

  test('compound lifts come first and use 8 to 12 reps', () => {
    for (const day of DAYS) {
      const first = day.slots[0];
      assert.deepEqual([first.sets, first.lo, first.hi, first.rest], [3, 8, 12, 150]);
    }
  });

  test('every exercise has a known load, a group, a setup and two to four cues', () => {
    for (const [id, ex] of Object.entries(EXERCISES)) {
      assert.ok(LOADS.includes(ex.load), `${id} load`);
      assert.ok(GROUPS.includes(ex.group), `${id} group`);
      assert.ok(ex.setup && ex.setup.length > 10, `${id} setup`);
      assert.ok(ex.cues.length >= 2 && ex.cues.length <= 4, `${id} cues`);
      if (ex.load === 'bodyweight') assert.ok(ex.harder, `${id} harder variation`);
    }
  });

  test('exercises that repeat share one record: lat pulldown and Smith calf raise', () => {
    const uses = (id) => DAYS.filter((d) => d.slots.some((s) => s.exercise === id)).map((d) => d.id);
    assert.deepEqual(uses('lat-pulldown'), ['upper-a', 'upper-b']);
    assert.deepEqual(uses('smith-calf-raise'), ['lower-a', 'lower-b']);
  });

  test('per-side exercises are the split squat and the cable lateral raise', () => {
    const perSide = DAYS.flatMap((d) => d.slots).map((s) => s.exercise).filter((id) => EXERCISES[id].perSide);
    assert.deepEqual(perSide, ['smith-split-squat', 'cable-lateral-raise']);
  });

  test('every lift of the two programs, and every alternate, is in the library, which holds more besides for a program of the owner\u2019s own', () => {
    const used = new Set(ALL_DAYS.flatMap((d) => d.slots).flatMap((s) => [s.exercise, s.alternate]).filter(Boolean));
    for (const id of used) assert.ok(Object.hasOwn(EXERCISES, id), id);
    assert.equal(used.size, 38);
    assert.equal(Object.keys(EXERCISES).length, 75);
  });

  test('what each lift starts at in a program of the owner\u2019s own is what the brief\u2019s program gives it', () => {
    // The library's own figures for a lift were taken from where the brief first uses it.
    const first = new Map();
    for (const day of DAYS) for (const slot of day.slots) if (!first.has(slot.exercise)) first.set(slot.exercise, slot);
    for (const [id, slot] of first) assert.deepEqual(EXERCISES[id].plan, [slot.sets, slot.lo, slot.hi, slot.rest], id);
  });
});

describe('The Focus program', () => {
  const focus = PROGRAMS.focus;

  test('there are two programs, offered as Overall then Focus', () => {
    assert.deepEqual(PROFILES, ['overall', 'focus']);
    assert.deepEqual(Object.keys(PROGRAMS), PROFILES);
    for (const id of PROFILES) {
      const program = PROGRAMS[id];
      assert.equal(program.id, id);
      for (const field of ['name', 'about', 'eyebrow', 'note']) assert.ok(program[field] && program[field].length > 3, `${id} ${field}`);
      assert.equal(program.days.length, 4, 'four days, as the week is counted');
    }
  });

  test('rotation is Glutes A, Upper, Glutes B, Glutes C', () => {
    assert.deepEqual(focus.days.map((d) => d.id), ['glutes-a', 'focus-upper', 'glutes-b', 'glutes-c']);
    assert.deepEqual(focus.days.map((d) => d.name), ['Glutes A', 'Upper', 'Glutes B', 'Glutes C']);
  });

  test('no day of one program has the id of a day of the other, so the log always knows which it was', () => {
    const ids = ALL_DAYS.map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, 8);
    for (const day of ALL_DAYS) assert.equal(dayById(day.id), day);
    assert.equal(dayById('nowhere'), null);
  });

  test('working sets per day: 12, 16, 12, 14', () => {
    assert.deepEqual(focus.days.map((d) => d.slots.reduce((n, s) => n + s.sets, 0)), [12, 16, 12, 14]);
  });

  test('weekly working sets total 54, with more for the glutes and hamstrings than for anything else', () => {
    const byGroup = setsByGroup(focus.days);
    assert.deepEqual(byGroup, {
      'Hamstrings and glutes': 20, Quads: 7, Core: 6, Shoulders: 11, Back: 8, Chest: 2,
    });
    assert.equal(Object.values(byGroup).reduce((a, b) => a + b, 0), 54);
    // More than twice what Overall gives them.
    assert.ok(byGroup['Hamstrings and glutes'] > 2 * setsByGroup(DAYS)['Hamstrings and glutes']);
  });

  test('the glutes are trained on three days, shoulders and back on two', () => {
    const daysWith = (group) => focus.days.filter((d) => d.slots.some((s) => EXERCISES[s.exercise].group === group)).map((d) => d.id);
    assert.deepEqual(daysWith('Hamstrings and glutes'), ['glutes-a', 'glutes-b', 'glutes-c']);
    assert.deepEqual(daysWith('Shoulders'), ['focus-upper', 'glutes-c']);
    assert.deepEqual(daysWith('Back'), ['focus-upper', 'glutes-c']);
  });

  test('every slot points at real exercises, and compound lifts come first at 3 sets of 8 to 12', () => {
    for (const day of focus.days) {
      for (const slot of day.slots) {
        assert.ok(EXERCISES[slot.exercise], `${day.id}: ${slot.exercise}`);
        if (slot.alternate) assert.ok(EXERCISES[slot.alternate], `${day.id}: ${slot.alternate}`);
        assert.ok(slot.lo < slot.hi && slot.sets >= 2 && slot.rest >= 60);
      }
      const first = day.slots[0];
      assert.deepEqual([first.sets, first.lo, first.hi, first.rest], [3, 8, 12, 150]);
      assert.notEqual(EXERCISES[first.exercise].load, 'bodyweight', 'the first lift of a day is one that gets warm-up sets');
    }
  });

  test('per-side exercises: the split squat, the two leg raises and bridges, the lunge, the lateral raise and the Pallof press', () => {
    const perSide = [...new Set(focus.days.flatMap((d) => d.slots).map((s) => s.exercise).filter((id) => EXERCISES[id].perSide))];
    assert.deepEqual(perSide, ['smith-split-squat', 'side-lying-leg-raise', 'cable-lateral-raise', 'smith-reverse-lunge', 'single-leg-glute-bridge', 'pallof-press']);
  });
});

describe('Rules that hold for every program', () => {
  for (const id of PROFILES) {
    const { days, name } = PROGRAMS[id];

    test(`${name}: a lift that comes up twice keeps one rep range and one alternate, because it has one record`, () => {
      const seen = new Map();
      for (const day of days) {
        for (const slot of day.slots) {
          const now = { lo: slot.lo, hi: slot.hi, alternate: slot.alternate };
          if (seen.has(slot.exercise)) assert.deepEqual(now, seen.get(slot.exercise), `${slot.exercise} on ${day.id}`);
          seen.set(slot.exercise, now);
        }
      }
    });

    test(`${name}: no day needs dumbbells, which not every owner has: they come in only as alternates`, () => {
      for (const day of days) {
        for (const slot of day.slots) assert.notEqual(EXERCISES[slot.exercise].load, 'dumbbell', `${day.id}: ${slot.exercise}`);
      }
    });

    test(`${name}: no lift is its own alternate, and no day has the same lift twice`, () => {
      for (const day of days) {
        const lifts = day.slots.map((s) => s.exercise);
        assert.equal(new Set(lifts).size, lifts.length, day.id);
        for (const slot of day.slots) assert.notEqual(slot.exercise, slot.alternate);
      }
    });
  }

  test('a lift that is in both programs is the same lift, so its weights carry across', () => {
    const inOverall = new Set(DAYS.flatMap((d) => d.slots).map((s) => s.exercise));
    const shared = [...new Set(PROGRAMS.focus.days.flatMap((d) => d.slots).map((s) => s.exercise))].filter((id) => inOverall.has(id));
    assert.deepEqual(shared.sort(), [
      'cable-lateral-raise', 'cable-pull-through', 'face-pull', 'hanging-knee-raise', 'incline-smith-press', 'lat-pulldown',
      'romanian-deadlift', 'seated-cable-row', 'smith-hip-thrust', 'smith-shoulder-press', 'smith-split-squat', 'smith-squat',
    ]);
  });
});

describe('The cue sheet for review', () => {
  const sheet = readFileSync(new URL('../CUES.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

  test('CUES.md is what the app shows: run "npm run cues" after changing a cue', () => {
    assert.equal(sheet, cuesMarkdown());
  });

  test('it carries every exercise, with every one of its cues', () => {
    for (const ex of Object.values(EXERCISES)) {
      assert.ok(sheet.includes(ex.name), ex.name);
      assert.ok(sheet.includes(`Setup: ${ex.setup}`), `${ex.name} setup`);
      for (const cue of ex.cues) assert.ok(sheet.includes(`- ${cue}`), `${ex.name}: ${cue}`);
    }
  });
});
