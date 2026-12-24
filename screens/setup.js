/** First-run setup: equipment, then the week. Every value has a working default. */

import { h, icon } from '../ui.js';
import { appMark, section } from './parts.js';
import { barsEditor, platesEditor, cableEditor, dumbbellEditor, daysEditor, easeInEditor } from './equipment.js';
import { backupFileInput } from './settings.js';

const STEPS = [
  { id: 'welcome' },
  {
    id: 'bars', title: 'Bars and plates',
    lead: 'Check these against your rack. They decide which weights the app can ask you to load.',
    body: (app) => [section('Bars', barsEditor(app)), section('Plates, in pairs', platesEditor(app))],
  },
  {
    id: 'cable', title: 'Cable stack',
    lead: 'Read the step from the labels on your weight stack. You can change it later in Settings.',
    body: (app) => section(null, cableEditor(app)),
  },
  {
    id: 'dumbbells', title: 'Dumbbells',
    lead: 'Optional. List the weights you own so the dumbbell alternates can be used.',
    body: (app) => section(null, dumbbellEditor(app)),
  },
  {
    id: 'week', title: 'Your week',
    lead: 'Pick the days you plan to train.',
    body: (app) => [section(null, daysEditor(app)), section(null, easeInEditor(app))],
  },
];

const POINTS = [
  ['today', 'Built on your rack', 'Every load is made from the bars, plates and stack you own.'],
  ['up', 'Adds weight for you', 'Reach the rep goal on every set and the next step is worked out.'],
  ['check', 'Works with no signal', 'Everything runs and stays on this phone. Nothing is sent anywhere.'],
];

function welcome() {
  return h('div', { class: 'welcome' },
    appMark(84),
    h('h1', { class: 'welcome-title' }, 'Your training log'),
    h('p', { class: 'welcome-lead' }, 'A four-day program on your own equipment, with every set recorded and every next weight decided.'),
    h('ul', { class: 'points' }, POINTS.map(([name, title, text]) => h('li', { class: 'point' },
      h('span', { class: 'point-icon' }, icon(name, 22)),
      h('span', { class: 'point-text' }, h('strong', null, title), h('span', null, text))))));
}

export function setupScreen(app) {
  const index = Math.max(0, Math.min(STEPS.length - 1, app.ui.setupStep || 0));
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  const move = (to, enter) => app.view((ui) => { ui.setupStep = to; app.entering(enter); });
  const next = () => {
    if (!last) { move(index + 1, 'push'); return; }
    app.entering('tab');
    app.update((doc) => { doc.setupComplete = true; });
    app.afterSetup();
  };

  const body = index === 0
    ? welcome()
    : [
      h('header', { class: 'setup-head' },
        h('div', { class: 'steps', role: 'img', 'aria-label': `Step ${index} of ${STEPS.length - 1}` },
          STEPS.slice(1).map((_, i) => h('span', { class: `step-dot${i < index ? ' is-on' : ''}` }))),
        h('h1', { class: 'title' }, step.title),
        h('p', { class: 'lead' }, step.lead)),
      step.body(app),
    ];

  const bottom = h('div', { class: 'footer-actions' },
    h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'setup-next' }, onclick: next },
      index === 0 ? 'Set up my equipment' : last ? 'Finish setup' : 'Continue'),
    index > 0
      ? h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'setup-back' }, onclick: () => move(index - 1, 'pop') }, 'Back')
      // A phone that lost the app (or a new phone) starts here, so the way back to a saved log is here too.
      : h('label', { class: 'btn btn-quiet', dataset: { action: 'restore' } }, 'Restore from a backup file', backupFileInput(app)));

  return { key: `setup-${step.id}`, body, bottom };
}
