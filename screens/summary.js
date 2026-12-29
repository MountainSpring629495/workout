/** The summary shown when a workout ends, and again from the history list. */

import { h, icon } from '../ui.js';
import * as S from '../session.js';
import { EXERCISES, dayById } from '../program.js';
import { fmtDate, fmtMinutes, fmtNumber, setsText, outcomeText, recordText } from '../format.js';
import { navBar, section, tile, outcomeBadge, banner } from './parts.js';

function comparison(day, sum) {
  if (!sum.previous) {
    return `This is your first ${day.name}. After the next one you will see how the two compare.`;
  }
  const when = fmtDate(sum.previous.startedAt, { day: 'numeric', month: 'short' });
  const before = `${fmtNumber(sum.previousVolume)} lb on ${when}`;
  if (sum.change == null) return `Your last ${day.name} was ${before}.`;
  const pct = Math.round(Math.abs(sum.change) * 100);
  if (pct === 0) return `Volume is level with your last ${day.name} (${before}).`;
  return `Volume is ${sum.change > 0 ? 'up' : 'down'} ${pct}% on your last ${day.name} (${before}).`;
}

/** "41 min" as a figure and its unit; a longer time ("1 h 5 min") stays whole. */
function durationTile(minutes) {
  const text = fmtMinutes(minutes);
  const short = text.match(/^(\d+) (min)$/);
  return short ? tile('Duration', short[1], short[2]) : tile('Duration', text);
}

export function summaryScreen(app, route) {
  const doc = app.doc;
  const session = doc.sessions.find((s) => s.id === route.id);
  if (!session) return { key: 'summary-none', body: h('div', { class: 'empty' }, 'This workout is no longer in the log.') };
  const day = dayById(session.dayId) || { name: session.dayId };
  const sum = S.sessionSummary(doc, session);
  const fresh = Boolean(route.fresh);

  const body = [
    h('div', { class: `hero${fresh ? ' is-fresh' : ''}` },
      h('span', { class: 'hero-badge' }, icon('check', 34)),
      h('h1', { class: 'hero-title' }, fresh ? `${day.name} Complete` : day.name),
      h('p', { class: 'hero-sub' }, fmtDate(session.startedAt, { weekday: 'long', day: 'numeric', month: 'long' }))),

    h('div', { class: 'tiles' },
      durationTile(sum.minutes),
      tile('Sets', String(sum.done), `of ${sum.planned}`),
      tile('Volume', fmtNumber(sum.volume), 'lb')),

    h('p', { class: 'compare' }, comparison(day, sum)),

    sum.records.length ? section('Records',
      h('div', { class: 'group' }, sum.records.map((rec) => h('div', { class: 'row' },
        h('span', { class: 'row-lead is-star' }, icon('star', 22)),
        h('span', { class: 'row-text' },
          h('span', { class: 'row-title' }, EXERCISES[rec.exerciseId]?.name || rec.exerciseId),
          h('span', { class: 'row-sub' }, recordText(rec, rec.lo))))))) : null,

    section('Exercises',
      h('div', { class: 'group' }, session.entries.map((entry) => {
        const exercise = EXERCISES[entry.exerciseId];
        return h('div', { class: 'row result', dataset: { exercise: entry.exerciseId, outcome: entry.outcome } },
          h('span', { class: 'row-text' },
            h('span', { class: 'result-top' },
              h('span', { class: 'row-title' }, exercise?.name || entry.exerciseId),
              outcomeBadge(entry.outcome)),
            entry.sets.length ? h('span', { class: 'row-sub' }, setsText(entry.sets, exercise?.load === 'bodyweight')) : null,
            h('span', { class: 'result-next' }, outcomeText(entry, exercise))));
      }))),

    fresh && S.backupDue(doc) ? banner({
      key: 'backup-due', tone: 'info', iconName: 'export', title: 'Time for a Backup',
      text: `${S.sessionsSinceBackup(doc)} workouts are stored only on this phone.`,
      action: h('button', { class: 'btn btn-fill btn-small', type: 'button', onclick: () => app.exportBackup() }, 'Export Backup'),
    }) : null,
  ];

  const bottom = fresh
    ? h('div', { class: 'footer-actions' }, h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'summary-done' }, onclick: () => app.home('today') }, 'Done'))
    : null;

  // It is opened from the dashboard, from the list of every workout, or from a lift's own sessions.
  const under = app.ui.stack[app.ui.stack.length - 2];
  const from = under?.name === 'history' ? 'Workouts' : under?.name === 'lift' ? 'the lift' : 'Progress';
  const bar = fresh ? null : navBar({ title: 'Workout', onBack: () => app.back(), backLabel: from });

  return { key: `summary-${session.id}`, bar, body, bottom };
}
