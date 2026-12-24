/** Today: the next workout, this week, and anything that needs attention. */

import { h, icon } from '../ui.js';
import * as S from '../session.js';
import { dayById } from '../program.js';
import { fmtDate, fmtMinutes, lb, WEEK_ORDER, WEEKDAYS_SHORT, WEEKDAYS_LONG } from '../format.js';
import { titleBar, banner } from './parts.js';

function notices(app) {
  const out = [];
  const { storage, sw, doc } = app;
  if (!storage.ok) {
    out.push(banner({
      key: 'n-save', tone: 'danger', iconName: 'alert', title: 'Changes are not being saved',
      text: storage.error || 'Storage is not available. Export a backup from Settings if you can.',
    }));
  }
  if (storage.damaged) {
    out.push(banner({
      key: 'n-damaged', tone: 'danger', iconName: 'alert', title: 'Stored data could not be read',
      text: 'The app has started fresh. If you have a backup file, import it in Settings.',
    }));
  } else if (storage.recovered) {
    out.push(banner({
      key: 'n-recovered', tone: 'warn', iconName: 'info', title: 'Restored from the previous saved copy',
      text: 'The latest save could not be read, so your last change may be missing.',
    }));
  }
  if (sw.waiting && !doc.activeSession) {
    out.push(banner({
      key: 'n-update', tone: 'info', iconName: 'up', title: 'Update ready',
      text: 'A new version has been downloaded.',
      action: h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'update' }, onclick: () => app.applyUpdate() }, 'Update now'),
    }));
  }
  if (!app.standalone) {
    out.push(banner({
      key: 'n-install', tone: 'info', iconName: 'info', title: 'Add this app to your Home Screen',
      text: 'In Safari, tap Share, then Add to Home Screen, and leave Open as Web App on. Opened from there it works offline and keeps your log.',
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
  const day = active ? dayById(active.dayId) : S.nextDay(doc);
  const plan = S.planDay(doc, day);
  const trainingDay = doc.settings.trainingDays.includes(week.today);

  let state = 'ready';
  if (active) state = 'active';
  else if (week.doneToday) state = 'done';
  else if (!trainingDay) state = 'rest';

  const label = { ready: 'Today\u2019s workout', active: 'In progress', done: 'Done for today', rest: 'Rest day' }[state];
  let meta;
  if (active) {
    const p = S.activeProgress(active);
    meta = `${p.done} of ${p.planned} sets done`;
  } else {
    meta = `${plan.length} exercises \u00b7 about ${fmtMinutes(S.dayEstimateMinutes(doc, day))}`;
  }

  let aside = null;
  if (state === 'done') aside = 'Nice work. This is next in the rotation.';
  if (state === 'rest') {
    const when = nextTrainingDay(doc.settings.trainingDays, week.today);
    aside = when ? `Your next training day is ${when}. This is next in the rotation.` : 'This is next in the rotation.';
  }

  const quiet = state === 'done' || state === 'rest';
  const button = active
    ? h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'resume' }, onclick: () => app.openWorkout() }, 'Resume workout')
    : h('button', { class: `btn ${quiet ? 'btn-fill' : 'btn-primary'}`, type: 'button', dataset: { action: 'start' }, onclick: () => app.startWorkout() },
      quiet ? 'Start it anyway' : 'Start workout');

  return h('section', { class: `card next is-${state}`, key: 'next' },
    h('p', { class: 'card-label' }, label),
    h('h2', { class: 'next-name' }, day.name),
    h('p', { class: 'next-meta' }, meta),
    aside ? h('p', { class: 'next-aside' }, aside) : null,
    h('ol', { class: 'next-list' }, plan.map((p) => h('li', { class: 'next-item' },
      h('span', { class: 'next-ex' }, p.exercise.name),
      h('span', { class: 'next-rx' }, `${p.prescribed.sets} \u00d7 ${p.prescribed.lo}\u2013${p.prescribed.hi}`),
      h('span', { class: 'next-load' }, p.exercise.load === 'bodyweight' ? 'BW' : p.target != null ? lb(p.target) : '\u2014')))),
    button);
}

function weekCard(app, week) {
  const trainingDays = app.doc.settings.trainingDays;
  const streak = week.streak > 0
    ? `${week.streak}-week streak`
    : 'No streak yet';
  return h('section', { class: 'card week', key: 'week' },
    h('div', { class: 'week-top' },
      h('div', null,
        h('p', { class: 'card-label' }, 'This week'),
        h('p', { class: 'week-count' }, h('span', { class: 'week-num' }, String(week.thisWeek)), ` of ${week.target} sessions`)),
      h('span', { class: `pill${week.streak > 0 ? ' is-on' : ''}` }, icon('bolt', 14), streak)),
    h('div', { class: 'week-bar', role: 'img', 'aria-label': `${week.thisWeek} of ${week.target} sessions done` },
      Array.from({ length: week.target }, (_, i) => h('span', { class: `week-seg${i < week.thisWeek ? ' is-on' : ''}` }))),
    h('div', { class: 'week-days' }, WEEK_ORDER.map((day) => {
      const trained = week.trainedDays.has(day);
      const planned = trainingDays.includes(day);
      const cls = `week-day${day === week.today ? ' is-today' : ''}${trained ? ' is-trained' : planned ? ' is-planned' : ''}`;
      const state = trained ? 'trained' : planned ? 'training day' : 'rest day';
      return h('span', { class: cls, role: 'img', 'aria-label': `${WEEKDAYS_LONG[day]}: ${state}` },
        h('span', { class: 'week-day-name' }, WEEKDAYS_SHORT[day].charAt(0)),
        h('span', { class: 'week-day-dot' }, trained ? icon('check', 14) : null));
    })));
}

export function todayScreen(app) {
  const now = app.now();
  const week = S.weekOverview(app.doc, now);
  return {
    body: [
      titleBar({ eyebrow: fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' }), title: 'Today' }),
      notices(app),
      workoutCard(app, week),
      weekCard(app, week),
    ],
  };
}
