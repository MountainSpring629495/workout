/** Editors for equipment and schedule. Shared by first-run setup and Settings. */

import { h, icon, counter, toggle, numberField, parseNumber } from '../ui.js';
import * as E from '../engine.js';
import { weeklyTarget } from '../session.js';
import { STANDARD_PLATES, HORN_PLATE_SIZES, DUMBBELL_PRESETS, dumbbellPreset } from '../model.js';
import { fmtWeight, WEEK_ORDER, WEEKDAYS_LONG } from '../format.js';
import { group, row, note } from './parts.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const round2 = (n) => Math.round(n * 100) / 100;

/** "45 to 245 lb, smallest step 10 lb" */
export function loadSummary(list) {
  if (!list.length) return 'Nothing can be loaded';
  if (list.length === 1) return `${fmtWeight(list[0])} lb only`;
  let step = Infinity;
  for (let i = 1; i < list.length; i++) step = Math.min(step, round2(list[i] - list[i - 1]));
  return `${fmtWeight(list[0])} to ${fmtWeight(list[list.length - 1])} lb, smallest step ${fmtWeight(step)} lb`;
}

export function barsEditor(app) {
  const s = app.doc.settings;
  const set = (field) => (n) => app.update((doc) => { doc.settings[field] = round2(clamp(n, 1, 200)); });
  return group(
    row({
      title: 'Barbell', sub: 'Olympic bar',
      trailing: numberField({ value: s.barWeight, unit: 'lb', label: 'Barbell weight in pounds', onChange: set('barWeight'), onBlur: () => app.render() }),
    }),
    row({
      title: 'Smith Machine Bar', sub: 'No counterbalance',
      trailing: numberField({ value: s.smithBarWeight, unit: 'lb', label: 'Smith bar weight in pounds', onChange: set('smithBarWeight'), onBlur: () => app.render() }),
    }));
}

function setPairs(app, size, count) {
  app.update((doc) => {
    const s = doc.settings;
    const key = String(size);
    const before = s.platePairs[key] || 0;
    if (count <= 0) delete s.platePairs[key]; else s.platePairs[key] = count;
    // Small plates can go on the cable horns as soon as they are owned.
    if (HORN_PLATE_SIZES.includes(size)) {
      const listed = s.cable.hornPlates.includes(size);
      if (count > 0 && before === 0 && !listed) s.cable.hornPlates = [...s.cable.hornPlates, size].sort((a, b) => a - b);
      if (count <= 0 && listed) s.cable.hornPlates = s.cable.hornPlates.filter((p) => p !== size);
    }
  });
}

export function platesEditor(app) {
  const s = app.doc.settings;
  const sizes = [...new Set([...STANDARD_PLATES, ...Object.keys(s.platePairs).map(Number)])].sort((a, b) => b - a);
  return [
    group(sizes.map((size) => {
      const pairs = s.platePairs[String(size)] || 0;
      return row({
        key: `plate-${size}`,
        title: `${fmtWeight(size)} lb`,
        trailing: counter({
          text: pairs === 0 ? 'None' : pairs === 1 ? '1 pair' : `${pairs} pairs`,
          label: `pairs of ${fmtWeight(size)} pound plates`,
          canDec: pairs > 0, canInc: pairs < 10,
          onStep: (dir) => setPairs(app, size, clamp(pairs + dir, 0, 10)),
        }),
      });
    })),
    note(h('strong', null, 'Barbell: '), loadSummary(E.loadableWeights('barbell', s)), '.'),
    note(h('strong', null, 'Smith machine: '), loadSummary(E.loadableWeights('smith', s)), '.'),
    (s.platePairs['2.5'] || 0) === 0
      ? note('A pair of 2.5 lb plates would halve the smallest barbell step and give finer steps on the cable stack.')
      : null,
  ];
}

export function cableEditor(app) {
  const s = app.doc.settings;
  const owned = (size) => (s.platePairs[String(size)] || 0) > 0;
  const setStep = (n) => app.update((doc) => {
    const cable = doc.settings.cable;
    cable.step = round2(clamp(n, 1, 100));
    if (cable.max < cable.step) cable.max = cable.step;
  });
  const setMax = (n) => app.update((doc) => {
    const cable = doc.settings.cable;
    cable.max = round2(clamp(n, cable.step, 1000));
  });
  const toggleHorn = (size) => app.update((doc) => {
    const cable = doc.settings.cable;
    cable.hornPlates = cable.hornPlates.includes(size)
      ? cable.hornPlates.filter((p) => p !== size)
      : [...cable.hornPlates, size].sort((a, b) => a - b);
  });
  return [
    group(
      row({
        title: 'Step per Plate', sub: 'As labelled on the stack',
        trailing: numberField({ value: s.cable.step, unit: 'lb', label: 'Cable stack step in pounds', onChange: setStep, onBlur: () => app.render() }),
      }),
      row({
        title: 'Stack Maximum',
        trailing: numberField({ value: s.cable.max, unit: 'lb', label: 'Cable stack maximum in pounds', onChange: setMax, onBlur: () => app.render() }),
      }),
      h('div', { class: 'row is-stacked' },
        h('span', { class: 'row-text' },
          h('span', { class: 'row-title' }, 'Small Plates on the Horns'),
          h('span', { class: 'row-sub' }, 'Sizes you are happy to add to the stack for finer steps')),
        h('div', { class: 'chips' }, HORN_PLATE_SIZES.map((size) => {
          const on = s.cable.hornPlates.includes(size);
          return h('button', {
            class: `chip${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on), disabled: !owned(size) && !on,
            onclick: () => toggleHorn(size),
          }, on ? icon('check', 16) : null, `${fmtWeight(size)} lb`);
        })))),
    note(h('strong', null, 'Cable: '), loadSummary(E.loadableWeights('cable', s)), '.'),
    note('Labelled in kilograms? Multiply by 2.2, so a 5 kg plate is 11 lb.'),
    note('Cable loads are logged as the weight selected on the stack. With 2:1 pulleys a single handle feels like roughly half of it.'),
  ];
}

export function dumbbellEditor(app) {
  const s = app.doc.settings;
  const form = app.ui.dumbbellForm || (app.ui.dumbbellForm = { from: '', to: '', step: '5' });
  const field = (name, placeholder, label) => h('input', {
    class: 'field field-small', type: 'text', inputmode: 'decimal', enterkeyhint: 'done', autocomplete: 'off',
    placeholder, 'aria-label': label, value: form[name], dataset: { field: name },
    oninput: (event) => { form[name] = event.currentTarget.value; },
    onkeydown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
  });
  const add = () => {
    const from = parseNumber(form.from);
    if (from == null || from <= 0) return;
    const to = parseNumber(form.to) ?? from;
    const step = Math.max(0.5, parseNumber(form.step) ?? 5);
    const weights = [];
    for (let w = from; w <= Math.max(from, to) + 1e-9 && weights.length < 80; w += step) weights.push(round2(clamp(w, 1, 300)));
    app.ui.dumbbellForm = { from: '', to: '', step: form.step };
    app.update((doc) => {
      doc.settings.dumbbells = [...new Set([...doc.settings.dumbbells, ...weights])].sort((a, b) => a - b);
    });
  };
  const remove = (weight) => app.update((doc) => { doc.settings.dumbbells = doc.settings.dumbbells.filter((w) => w !== weight); });
  const preset = dumbbellPreset(s.dumbbells);
  return [
    h('div', { class: 'card' },
      preset ? h('p', { class: 'preset-name', dataset: { preset: preset.id } }, icon('check', 16), preset.name) : null,
      s.dumbbells.length
        ? h('div', { class: 'chips' }, s.dumbbells.map((w) => h('button', {
          class: 'chip is-removable', type: 'button', key: `db-${w}`, 'aria-label': `Remove ${fmtWeight(w)} pounds`,
          onclick: () => remove(w),
        }, `${fmtWeight(w)} lb`, icon('close', 16))))
        : h('p', { class: 'muted' }, 'No dumbbells listed.'),
      h('div', { class: 'range-form' },
        h('label', { class: 'range-field' }, h('span', null, 'From'), field('from', '10', 'Lightest dumbbell in pounds')),
        h('label', { class: 'range-field' }, h('span', null, 'To'), field('to', '50', 'Heaviest dumbbell in pounds')),
        h('label', { class: 'range-field' }, h('span', null, 'Step'), field('step', '5', 'Step between dumbbells in pounds')),
        h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'add-dumbbells' }, onclick: add }, 'Add')),
      h('div', { class: 'card-actions' },
        // A set that fills the list in one tap, offered whenever the list is not already it.
        preset ? null : DUMBBELL_PRESETS.map((set) => h('button', {
          class: 'btn-text', type: 'button', dataset: { action: 'use-preset', preset: set.id },
          onclick: () => app.update((doc) => { doc.settings.dumbbells = [...set.weights]; }),
        }, `Use ${set.name.replace(/^Bowflex /, '')}`)),
        s.dumbbells.length
          ? h('button', { class: 'btn-text is-muted', type: 'button', dataset: { action: 'clear-dumbbells' }, onclick: () => app.update((doc) => { doc.settings.dumbbells = []; }) }, 'Clear All')
          : null)),
    preset ? note(`The ${preset.weights.length} settings of a pair of ${preset.name} dumbbells, ${fmtWeight(preset.weights[0])} to ${fmtWeight(preset.weights[preset.weights.length - 1])} lb each.`) : null,
    note('Weights are per dumbbell. For one pair, fill in From only. Tap a weight to remove it.'),
    note('Until weights are listed here, dumbbell alternates stay unavailable, and a dumbbell lift in a program of your own has nothing to load.'),
  ];
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

export function daysEditor(app) {
  const days = app.doc.settings.trainingDays;
  const target = weeklyTarget(app.doc);
  const flip = (day) => app.update((doc) => {
    const set = new Set(doc.settings.trainingDays);
    if (set.has(day)) set.delete(day); else set.add(day);
    doc.settings.trainingDays = [...set].sort((a, b) => a - b);
  });
  return [
    h('div', { class: 'card' },
      h('div', { class: 'daychips', role: 'group', 'aria-label': 'Training days' }, WEEK_ORDER.map((day) => {
        const on = days.includes(day);
        return h('button', {
          class: `daychip${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': WEEKDAYS_LONG[day],
          onclick: () => flip(day),
        }, WEEKDAYS_LONG[day].charAt(0));
      }))),
    // A full week is one workout of each day of the program: four for the two that are built in.
    note(days.length === target
      ? `${COUNT[target]} training ${target === 1 ? 'day' : 'days'} a week. The next workout is always the next in the rotation, so a missed day never skips a session.`
      : `The program is built for ${COUNT[target].toLowerCase()} ${target === 1 ? 'session' : 'sessions'} a week. You have picked ${days.length}.`),
  ];
}

export function easeInEditor(app) {
  return group(row({
    title: 'Ease In',
    sub: 'For the first two times through each day, exercises with 3 sets are done for 2',
    trailing: toggle({ checked: app.doc.settings.easeIn, label: 'Ease In', onChange: (on) => app.update((doc) => { doc.settings.easeIn = on; }) }),
  }));
}
