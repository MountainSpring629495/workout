/** First-run setup: the program, the equipment, then the week. Every value has a working default. */

import { h, icon } from '../ui.js';
import { emblem, section, banner } from './parts.js';
import { barsEditor, platesEditor, cableEditor, dumbbellEditor, daysEditor, easeInEditor } from './equipment.js';
import { backupFileInput } from './settings.js';
import { profileSetup } from './profile.js';

const STEPS = [
  { id: 'welcome' },
  {
    id: 'profile', title: 'What Are You Training For?',
    lead: 'Choose the program this phone follows, or build your own. You can change it later, and nothing you log is lost if you do.',
    body: (app) => section(null, profileSetup(app)),
  },
  {
    id: 'bars', title: 'Bars and Plates',
    lead: 'Check these against your rack. They decide which weights the app can ask you to load.',
    body: (app) => [section('Bars', barsEditor(app)), section('Plates, in Pairs', platesEditor(app))],
  },
  {
    id: 'cable', title: 'Cable Stack',
    lead: 'Read the step from the labels on your weight stack. You can change it later in Settings.',
    body: (app) => section(null, cableEditor(app)),
  },
  {
    id: 'dumbbells', title: 'Dumbbells',
    lead: 'Filled in for a pair of Bowflex SelectTech 552 dumbbells. Change the list if yours are different, or clear it if you have none.',
    body: (app) => section(null, dumbbellEditor(app)),
  },
  {
    id: 'week', title: 'Your Week',
    lead: 'Pick the days you plan to train.',
    body: (app) => [section(null, daysEditor(app)), section(null, easeInEditor(app))],
  },
];

const POINTS = [
  ['today', 'Built on Your Rack', 'Every load is made from the bars, plates and stack you own.'],
  ['progress', 'Adds Weight for You', 'Reach the rep goal on every set and the next step is worked out.'],
  ['lock', 'Works with No Signal', 'Everything runs and stays on this phone. Nothing is sent anywhere.'],
];

function welcome(app) {
  return h('div', { class: 'welcome' },
    // In a browser, what is set up here stays in the browser. The Home Screen icon has a log of its own.
    app.standalone ? null : banner({
      key: 'n-install', tone: 'info', iconName: 'export', title: 'Add to Home Screen First',
      text: 'Set the app up from its own icon. What you enter here in the browser stays in the browser.',
      action: h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'install' }, onclick: () => app.view((ui) => { ui.install = true; }) }, 'Show Me How'),
    }),
    emblem(96),
    h('h1', { class: 'welcome-title' }, 'Your Training Log'),
    h('p', { class: 'welcome-lead' }, 'A program on your own equipment, ready-made or built by you, with every set recorded and every next weight decided.'),
    h('ul', { class: 'points' }, POINTS.map(([name, title, text]) => h('li', { class: 'point' },
      h('span', { class: 'point-icon' }, icon(name, 30)),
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
    ? welcome(app)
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
      index === 0 ? 'Get Started' : last ? 'Finish Setup' : 'Continue'),
    index > 0
      ? h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'setup-back' }, onclick: () => move(index - 1, 'pop') }, 'Back')
      // A phone that lost the app (or a new phone) starts here, so the way back to a saved log is here too.
      : h('label', { class: 'btn btn-quiet', dataset: { action: 'restore' } }, 'Restore from a Backup', backupFileInput(app)));

  return { key: `setup-${step.id}`, body, bottom };
}
