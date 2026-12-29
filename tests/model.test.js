// What a new set-up starts with, and what an older document is given when it is loaded.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDoc, defaultSettings, migrate, DUMBBELL_PRESETS, dumbbellPreset, SCHEMA_VERSION } from '../model.js';
import * as E from '../engine.js';
import * as S from '../session.js';
import { dayById } from '../program.js';

const clone = (value) => JSON.parse(JSON.stringify(value));

describe('Dumbbells: a pair of Bowflex SelectTech 552', () => {
  const [selecttech] = DUMBBELL_PRESETS;

  test('the fifteen settings the maker lists: 2.5 lb steps to 25 lb, 5 lb steps to 50 lb, then 52.5 lb', () => {
    assert.equal(selecttech.id, 'selecttech-552');
    assert.equal(selecttech.name, 'Bowflex SelectTech 552');
    assert.deepEqual(selecttech.weights, [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5]);
    assert.equal(selecttech.weights.length, 15);
  });

  test('a new set-up starts with them, in a list of its own', () => {
    const settings = defaultSettings();
    assert.deepEqual(settings.dumbbells, selecttech.weights);
    assert.notEqual(settings.dumbbells, selecttech.weights);
    settings.dumbbells.push(60);
    assert.equal(selecttech.weights.length, 15, 'changing one set-up does not change the preset');
    assert.deepEqual(defaultDoc().settings.dumbbells, selecttech.weights);
  });

  test('the engine loads exactly those weights, and steps through them one setting at a time', () => {
    const settings = defaultSettings();
    assert.deepEqual([...E.loadableWeights('dumbbell', settings)], selecttech.weights);
    const next = (weight) => E.nextStep({ loadType: 'dumbbell', lo: 8, hi: 12, weight, settings }).W2;
    assert.equal(next(5), 7.5);
    assert.equal(next(22.5), 25);
    assert.equal(next(25), 30);
    assert.equal(next(50), 52.5);
    assert.equal(next(52.5), null);
    assert.equal(E.nextStep({ loadType: 'dumbbell', lo: 8, hi: 12, weight: 52.5, settings }).atMax, true);
    assert.deepEqual(E.plateBreakdown('dumbbell', 17.5, settings), { kind: 'dumbbell', each: 17.5 });
  });

  test('so the dumbbell alternates can be used from the first day', () => {
    const doc = defaultDoc();
    assert.equal(S.isAvailable(doc, 'db-shoulder-press'), true);
    assert.equal(S.swapSlot(doc, 'upper-a', 2), true);
    assert.equal(S.exerciseForSlot(doc, dayById('upper-a'), 2), 'db-shoulder-press');
    // A first session starts at the lightest setting.
    assert.equal(S.planSlot(doc, dayById('upper-a'), 2).start, 5);
  });

  test('a list is recognised as the preset only when it is exactly it, in any order', () => {
    assert.equal(dumbbellPreset(selecttech.weights), selecttech);
    assert.equal(dumbbellPreset([...selecttech.weights].reverse()), selecttech);
    assert.equal(dumbbellPreset(selecttech.weights.slice(1)), null);
    assert.equal(dumbbellPreset([...selecttech.weights, 55]), null);
    assert.equal(dumbbellPreset([]), null);
    assert.equal(dumbbellPreset(null), null);
    assert.equal(dumbbellPreset(selecttech.weights.map((w) => (w === 30 ? 32.5 : w))), null);
  });
});

describe('A document from before this version', () => {
  /* As version 1.2.0 stored it: no appearance, and the dumbbell list as the owner left it. */
  const older = (dumbbells) => {
    const doc = clone(defaultDoc());
    doc.setupComplete = true;
    delete doc.settings.appearance;
    doc.settings.dumbbells = dumbbells;
    return doc;
  };

  test('keeps its dumbbell list as it was, also when that was empty', () => {
    assert.deepEqual(migrate(older([])).settings.dumbbells, []);
    assert.deepEqual(migrate(older([10, 20, 30])).settings.dumbbells, [10, 20, 30]);
  });

  test('a document with no dumbbell list at all is given an empty one, not someone else\u2019s equipment', () => {
    const doc = older([]);
    delete doc.settings.dumbbells;
    assert.deepEqual(migrate(doc).settings.dumbbells, []);
  });

  test('is given the green theme and the green barbell, and is otherwise untouched', () => {
    const doc = older([15]);
    const loaded = migrate(clone(doc));
    assert.deepEqual(loaded.settings.appearance, { tint: 'green', icon: 'barbell-green' });
    assert.deepEqual({ ...loaded, settings: { ...loaded.settings, appearance: undefined } }, { ...doc, settings: { ...doc.settings, appearance: undefined } });
    assert.equal(loaded.schemaVersion, SCHEMA_VERSION);
  });
});

describe('Appearance in the stored document', () => {
  test('a choice of theme and icon survives a backup and a restore', () => {
    const doc = defaultDoc();
    doc.settings.appearance = { tint: 'indigo', icon: 'plate-black' };
    assert.deepEqual(migrate(clone(doc)).settings.appearance, { tint: 'indigo', icon: 'plate-black' });
    assert.deepEqual(migrate(clone(doc)), doc);
  });

  test('a theme or an icon this version does not have falls back to the usual one, each on its own', () => {
    const load = (appearance) => { const doc = clone(defaultDoc()); doc.settings.appearance = appearance; return migrate(doc).settings.appearance; };
    assert.deepEqual(load({ tint: 'mauve', icon: 'bars-gold' }), { tint: 'green', icon: 'bars-gold' });
    assert.deepEqual(load({ tint: 'gold', icon: 'kettlebell-gold' }), { tint: 'gold', icon: 'barbell-green' });
    assert.deepEqual(load('blue'), { tint: 'green', icon: 'barbell-green' });
    assert.deepEqual(load(null), { tint: 'green', icon: 'barbell-green' });
    assert.deepEqual(load({ tint: 7, icon: ['barbell-green'] }), { tint: 'green', icon: 'barbell-green' });
  });

  test('nothing else is kept in it: a stray field is dropped', () => {
    const doc = clone(defaultDoc());
    doc.settings.appearance = { tint: 'blue', icon: 'bars-blue', wallpaper: 'holiday.jpg' };
    assert.deepEqual(migrate(doc).settings.appearance, { tint: 'blue', icon: 'bars-blue' });
  });
});
