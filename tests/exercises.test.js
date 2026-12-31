// The exercise library: every entry is whole, says why it is here, and names sources that exist.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXERCISES, GROUPS, LOAD_LABEL, SOURCES, defaultSlot, exercisesIn, isExercise } from '../exercises.js';
import { ALL_DAYS } from '../program.js';
import { PROGRAM_LIMITS, cleanSlot, defaultSettings } from '../model.js';
import * as E from '../engine.js';
import { LINKS } from '../tools/sources.mjs';
import { libraryMarkdown } from '../tools/list-library.mjs';
import { findExercises } from '../screens/library.js';

const ALL = Object.values(EXERCISES);
const within = (value, [lo, hi]) => Number.isInteger(value) && value >= lo && value <= hi;

describe('The library as a whole', () => {
  test('holds 75 exercises, each under its own name and id', () => {
    assert.equal(ALL.length, 75);
    assert.equal(new Set(ALL.map((ex) => ex.name)).size, ALL.length, 'no two share a name');
    for (const [id, ex] of Object.entries(EXERCISES)) {
      assert.equal(ex.id, id);
      assert.match(id, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, id);
    }
  });

  test('the two built-in programs and their alternates use 38 of them; the other 37 are for a program of the owner\u2019s own', () => {
    const builtIn = new Set(ALL_DAYS.flatMap((day) => day.slots).flatMap((slot) => [slot.exercise, slot.alternate]).filter(Boolean));
    assert.equal(builtIn.size, 38);
    for (const id of builtIn) assert.ok(isExercise(id), id);
    assert.equal(ALL.length - builtIn.size, 37);
  });

  test('every muscle group has several to choose from', () => {
    for (const group of GROUPS) {
      const ids = exercisesIn(group);
      assert.ok(ids.length >= 2, `${group} has ${ids.length}`);
      for (const id of ids) assert.equal(EXERCISES[id].group, group);
    }
    assert.equal(GROUPS.reduce((n, group) => n + exercisesIn(group).length, 0), ALL.length, 'every exercise is in exactly one group');
  });

  test('a name that every object has is not an exercise', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '', null, undefined, 7, {}]) assert.equal(isExercise(name), false, String(name));
    assert.equal(isExercise('bench-press'), true);
  });
});

describe('Every exercise', () => {
  for (const ex of ALL) {
    test(`${ex.name}: can be loaded, starts at sets and reps the engine can work with, and says why it is here`, () => {
      assert.ok(Object.hasOwn(LOAD_LABEL, ex.load), 'a known kind of load');
      assert.ok(GROUPS.includes(ex.group), 'a known muscle group');
      assert.ok(ex.setup.length > 10 && ex.setup.endsWith('.'), 'a set-up line');
      assert.ok(ex.cues.length >= 2 && ex.cues.length <= 4, 'two to four cues');
      for (const cue of ex.cues) assert.ok(cue.length > 12 && /[.]$/.test(cue), cue);

      const [sets, lo, hi, rest] = ex.plan;
      assert.equal(ex.plan.length, 4);
      assert.ok(within(sets, PROGRAM_LIMITS.sets) && sets >= 2 && sets <= 4, `sets ${sets}`);
      assert.ok(within(lo, PROGRAM_LIMITS.reps) && within(hi, PROGRAM_LIMITS.reps) && lo < hi, `reps ${lo} to ${hi}`);
      assert.ok(within(rest, PROGRAM_LIMITS.rest) && rest % 15 === 0, `rest ${rest}`);
      // What a program starts it at is exactly what the model accepts as it stands.
      assert.deepEqual(defaultSlot(ex.id), { exercise: ex.id, sets, lo, hi, rest, alternate: null });
      assert.deepEqual(cleanSlot(defaultSlot(ex.id)), defaultSlot(ex.id));

      assert.ok(ex.why.length >= 40 && ex.why.length <= 260 && ex.why.endsWith('.'), `why is ${ex.why.length} characters`);
      assert.ok(Array.isArray(ex.src));
      for (const key of ex.src) assert.ok(Object.hasOwn(SOURCES, key), `source ${key}`);
      assert.equal(new Set(ex.src).size, ex.src.length);
      // One with no study behind it says so in as many words, instead of leaving it to be assumed.
      if (ex.src.length === 0) assert.match(ex.why, /No study (is cited for it|has measured it)\./);

      if (ex.load === 'bodyweight') assert.ok(ex.harder && ex.harder.length > 8, 'a harder variation to move on to');
      else assert.equal(ex.harder, undefined);
      if (ex.one) assert.equal(ex.load, 'dumbbell', 'only a dumbbell lift is done with one dumbbell');
      for (const flag of ['lower', 'perSide', 'one']) assert.equal(typeof ex[flag], 'boolean', flag);
    });
  }

  test('a new set-up can load every one of them: there is a weight to start each weighted lift at', () => {
    const settings = defaultSettings();
    for (const ex of ALL) {
      if (ex.load === 'bodyweight') continue;
      const list = E.loadableWeights(ex.load, settings);
      assert.ok(list.length > 1, `${ex.name} on ${ex.load}`);
      const step = E.nextStep({ loadType: ex.load, lowerBody: ex.lower, lo: ex.plan[1], hi: ex.plan[2], weight: list[0], settings });
      assert.ok(step.W2 > list[0], `${ex.name} has a next weight`);
    }
  });

  test('the wording keeps to plain marks: no dashes used as punctuation, no exclamation marks', () => {
    for (const ex of ALL) {
      for (const text of [ex.name, ex.setup, ex.why, ex.harder || '', ...ex.cues]) {
        assert.doesNotMatch(text, /[\u2013\u2014!]| - /, `${ex.name}: ${text}`);
      }
    }
  });
});

describe('The sources', () => {
  test('every source is used by at least one exercise, and is named with its year', () => {
    const used = new Set(ALL.flatMap((ex) => ex.src));
    assert.deepEqual([...used].sort(), Object.keys(SOURCES).sort());
    for (const [key, cite] of Object.entries(SOURCES)) {
      assert.match(cite, /, (19|20)\d\d$/, `${key}: ${cite}`);
      assert.match(key, new RegExp(`(^ace-|-${cite.slice(-4)}$)`), `${key} carries its year`);
    }
  });

  test('each has a link, kept out of the app and written into LIBRARY.md', () => {
    assert.deepEqual(Object.keys(LINKS).sort(), Object.keys(SOURCES).sort());
    for (const [key, link] of Object.entries(LINKS)) assert.match(link, /^https:\/\/[a-z0-9.-]+\/\S+$/, key);
    assert.equal(new Set(Object.values(LINKS)).size, Object.keys(LINKS).length, 'no two sources share a link');
    // The app carries the names only: it asks no other site for anything (tests/packaging.test.js holds it to that).
    assert.doesNotMatch(readFileSync(new URL('../exercises.js', import.meta.url), 'utf8'), /https?:/);
  });

  test('most of the library rests on a study: the few that do not are the brief\u2019s own lifts', () => {
    const uncited = ALL.filter((ex) => ex.src.length === 0).map((ex) => ex.id).sort();
    assert.deepEqual(uncited, ['cable-pull-through', 'db-curl', 'db-hammer-curl', 'rope-hammer-curl']);
    const builtIn = new Set(ALL_DAYS.flatMap((day) => day.slots).flatMap((slot) => [slot.exercise, slot.alternate]).filter(Boolean));
    for (const id of uncited) assert.ok(builtIn.has(id), `${id} came with the brief's program`);
  });
});

describe('LIBRARY.md', () => {
  const sheet = readFileSync(new URL('../LIBRARY.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

  test('is what the app holds: run "npm run library" after changing an exercise or a link', () => {
    assert.equal(sheet, libraryMarkdown());
  });

  test('carries every exercise with its reason, and every source with its link', () => {
    for (const ex of ALL) {
      assert.ok(sheet.includes(`### ${ex.name}\n`), ex.name);
      assert.ok(sheet.includes(ex.why), `${ex.name}: why`);
    }
    for (const key of Object.keys(SOURCES)) assert.ok(sheet.includes(`[${SOURCES[key]}](${LINKS[key]})`), key);
  });
});

describe('Looking through the library', () => {
  const ids = (list) => list.map((ex) => ex.id);

  test('with nothing typed and no group chosen, everything is there, in the order of the library', () => {
    assert.deepEqual(ids(findExercises('', null)), Object.keys(EXERCISES));
    assert.deepEqual(ids(findExercises('   ', null)), Object.keys(EXERCISES));
    assert.deepEqual(ids(findExercises(undefined, undefined)), Object.keys(EXERCISES));
  });

  test('a muscle group narrows it to that group', () => {
    for (const group of GROUPS) assert.deepEqual(ids(findExercises('', group)), exercisesIn(group));
  });

  test('what is typed is looked for in the name, the group and what it is loaded with, whatever the case', () => {
    assert.deepEqual(ids(findExercises('nordic', null)), ['nordic-curl']);
    assert.deepEqual(ids(findExercises('NORDIC  ', null)), ['nordic-curl']);
    assert.ok(ids(findExercises('dumbbell', null)).includes('goblet-squat'), 'by what it is loaded with');
    assert.ok(ids(findExercises('calves', null)).includes('smith-calf-raise'), 'by its group');
    // Every word has to be there, in any order.
    assert.deepEqual(ids(findExercises('press bench close', null)), ['close-grip-bench-press']);
    assert.deepEqual(ids(findExercises('curl', 'Hamstrings and glutes')), ['nordic-curl']);
    assert.deepEqual(findExercises('zzz', null), []);
  });
});
