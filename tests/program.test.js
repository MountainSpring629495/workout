// The program data must match section 8 of the brief.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAYS, EXERCISES, GROUPS, ROTATION } from '../program.js';
import { cuesMarkdown } from '../tools/list-cues.mjs';

const LOADS = ['barbell', 'smith', 'landmine', 'cable', 'dumbbell', 'bodyweight'];

describe('The program', () => {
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

  test('every exercise is reachable: in a day, or as a day\u2019s alternate', () => {
    const used = new Set(DAYS.flatMap((d) => d.slots).flatMap((s) => [s.exercise, s.alternate]).filter(Boolean));
    assert.deepEqual([...used].sort(), Object.keys(EXERCISES).sort());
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
