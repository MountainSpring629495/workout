/** Today: the next workout, this week, and anything that needs attention. */

import { h, icon } from '../ui.js';
import * as S from '../session.js';
import { fmtDate, fmtMinutes, lb, WEEK_ORDER, WEEKDAYS_SHORT, WEEKDAYS_LONG } from '../format.js';
import { titleBar, navBar, banner } from './parts.js';

function notices(app) {
  const out = [];
  const { storage, sw, doc } = app;
  if (!storage.ok) {
    out.push(banner({
      key: 'n-save', tone: 'danger', iconName: 'alert', title: 'Changes Are Not Being Saved',
      text: storage.error || 'Storage is not available. Export a backup from Settings if you can.',
    }));
  }
  if (storage.damaged) {
    out.push(banner({
      key: 'n-damaged', tone: 'danger', iconName: 'alert', title: 'Stored Data Could Not Be Read',
      text: 'The app has started fresh. If you have a backup file, import it in Settings.',
    }));
  } else if (storage.recovered) {
    out.push(banner({
      key: 'n-recovered', tone: 'warn', iconName: 'info', title: 'Restored from the Previous Copy',
      text: 'The latest save could not be read, so your last change may be missing.',
    }));
  }
  if (sw.waiting && !doc.activeSession) {
    out.push(banner({
      key: 'n-update', tone: 'info', iconName: 'import', title: 'Update Ready',
      text: 'A new version has been downloaded.',
      action: h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'update' }, onclick: () => app.applyUpdate() }, 'Update Now'),
    }));
  }
  if (!app.standalone) {
    out.push(banner({
      key: 'n-install', tone: 'info', iconName: 'export', title: 'Add to Home Screen',
      text: 'In Safari, tap Share, then Add to Home Screen, and leave Open as Web App on. Opened from there it works offline and keeps your log.',
      action: h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'install' }, onclick: () => app.view((ui) => { ui.install = true; }) }, 'Choose an Icon'),
    }));
  }
  return out;
}

/** The next training weekday after today, by name. */
function nextTrainingDay(trainingDays, today) {
  for (let i = 1; i <= 7; i++) {
    const day = (today + i) % 7;
    if (trainingDays.includes(day)) return i === 1 ? 'tomorrow' : `on ${WEEKDAYS_LONG[day]}`;
  }
  return null;
}

function workoutCard(app, week) {
  const doc = app.doc;
  const active = doc.activeSession;
  const day = active ? S.dayById(doc, active.dayId) : S.nextDay(doc);
  const plan = S.planDay(doc, day);
  const trainingDay = doc.settings.trainingDays.includes(week.today);

  let state = 'ready';
  if (active) state = 'active';
  else if (week.doneToday) state = 'done';
  else if (!trainingDay) state = 'rest';

  const label = { ready: 'Today\u2019s Workout', active: 'In Progress', done: 'Done for Today', rest: 'Rest Day' }[state];
  let meta;
  if (active) {
    const p = S.activeProgress(active);
    meta = `${p.done} of ${p.planned} sets done`;
  } else {
    meta = `${plan.length} ${plan.length === 1 ? 'exercise' : 'exercises'} \u00b7 about ${fmtMinutes(S.dayEstimateMinutes(doc, day))}`;
  }

  let aside = null;
  if (state === 'done') aside = 'Nice work. This is next in the rotation.';
  if (state === 'rest') {
    const when = nextTrainingDay(doc.settings.trainingDays, week.today);
    aside = when ? `Your next training day is ${when}. This is next in the rotation.` : 'This is next in the rotation.';
  }

  const quiet = state === 'done' || state === 'rest';
  const button = active
    ? h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'resume' }, onclick: () => app.openWorkout() }, 'Resume Workout')
    : h('button', { class: `btn ${quiet ? 'btn-fill' : 'btn-primary'}`, type: 'button', dataset: { action: 'start' }, onclick: () => app.startWorkout() },
      quiet ? 'Start Anyway' : 'Start Workout');

  // What each exercise will ask for: the weight to load, where there is one yet.
  // A lift in a program of the owner's own may need dumbbells that have since been taken off the list: it says so.
  const load = (p) => (p.exercise.load === 'bodyweight' ? 'Bodyweight' : p.start == null ? 'Needs dumbbells' : p.target != null ? lb(p.target) : '');

  return h('section', { class: `card next is-${state}`, key: 'next' },
    h('p', { class: 'card-label' }, label),
    h('h2', { class: 'next-name' }, day.name),
    h('p', { class: 'next-meta' }, meta),
    aside ? h('p', { class: 'next-aside' }, aside) : null,
    h('ol', { class: 'next-list' }, plan.map((p) => h('li', { class: 'next-item' },
      h('span', { class: 'next-ex' }, p.exercise.name),
      h('span', { class: 'next-load' }, load(p))))),
    button);
}

function weekCard(app, week) {
  const trainingDays = app.doc.settings.trainingDays;
  return h('section', { class: 'card week', key: 'week' },
    h('div', { class: 'week-top' },
      h('h2', { class: 'card-title' }, 'This Week'),
      h('p', { class: 'week-count' }, h('span', { class: 'week-num' }, String(week.thisWeek)), ` of ${week.target} ${week.target === 1 ? 'session' : 'sessions'}`)),
    h('div', { class: 'week-days' }, WEEK_ORDER.map((day) => {
      const trained = week.trainedDays.has(day);
      const planned = trainingDays.includes(day);
      const cls = `week-day${day === week.today ? ' is-today' : ''}${trained ? ' is-trained' : planned ? ' is-planned' : ''}`;
      const state = trained ? 'trained' : planned ? 'training day' : 'rest day';
      return h('span', { class: cls, role: 'img', 'aria-label': `${WEEKDAYS_LONG[day]}: ${state}` },
        h('span', { class: 'week-day-name' }, WEEKDAYS_SHORT[day].charAt(0)),
        h('span', { class: 'week-day-dot' }, trained ? icon('check', 16) : null));
    })),
    week.streak > 0
      ? h('p', { class: 'week-streak' }, icon('bolt', 16), `${week.streak}-week streak`)
      : null);
}

export function todayScreen(app) {
  const now = app.now();
  const week = S.weekOverview(app.doc, now);
  return {
    bar: navBar({ title: 'Today', large: true }),
    body: [
      titleBar({ eyebrow: fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' }), title: 'Today' }),
      notices(app),
      workoutCard(app, week),
      weekCard(app, week),
    ],
  };
}
