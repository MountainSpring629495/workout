/** The progress dashboard (section 12 of the brief). */

import { h, icon, segmented } from '../ui.js';
import * as S from '../session.js';
import { EXERCISES, GROUPS, dayById } from '../program.js';
import { fmtDate, fmtMinutes, fmtWeight, lb, setsText, recordText, dateFromKey } from '../format.js';
import { lineChart, barChart, weekStrip, dataTable, chartCard } from '../charts.js';
import { titleBar, navBar, section, chevron } from './parts.js';

const shortDate = (value) => fmtDate(value, { day: 'numeric', month: 'short' });

function weekTile(week) {
  const streak = week.streak === 0 ? 'No streak yet' : `${week.streak}-week streak`;
  const left = Math.max(0, week.target - week.thisWeek);
  return h('section', { class: 'card stat', key: 'stat-week' },
    h('p', { class: 'card-label' }, 'This Week'),
    h('p', { class: 'stat-value' }, h('span', { class: 'stat-num' }, String(week.thisWeek)), ` of ${week.target} sessions`),
    h('p', { class: 'stat-sub' }, icon('bolt', 16), streak, left === 0 ? ' \u00b7 week complete' : ` \u00b7 ${left} to go`));
}

function trendCard(app, width) {
  const doc = app.doc;
  const view = app.ui.progress;
  const logged = S.loggedExercises(doc);
  const exerciseId = logged.includes(view.exerciseId) ? view.exerciseId : logged[0] || null;
  const exercise = exerciseId ? EXERCISES[exerciseId] : null;
  const bodyweight = exercise?.load === 'bodyweight';
  const metric = bodyweight ? 'reps' : view.metric;
  const series = exerciseId ? S.trendSeries(doc, exerciseId, metric) : [];

  const measure = bodyweight ? 'Most reps in a set' : metric === 'top' ? 'Top-set weight, lb' : 'Best estimated 1RM, lb';
  const valueText = (v) => (bodyweight ? `${v} reps` : lb(Math.round(v * 10) / 10));
  const points = series.map((p) => ({
    t: Date.parse(p.at),
    value: p.value,
    valueText: valueText(p.value),
    shortText: bodyweight ? String(p.value) : fmtWeight(Math.round(p.value)),
    dateText: shortDate(p.at),
    detail: `${shortDate(p.at)} \u00b7 ${setsText(p.sets, bodyweight)}`,
  }));

  const controls = logged.length ? h('div', { class: 'chart-controls' },
    h('label', { class: 'select' },
      h('span', { class: 'sr-only' }, 'Exercise'),
      h('select', {
        value: exerciseId, 'aria-label': 'Exercise',
        onchange: (event) => { const id = event.currentTarget.value; app.view((ui) => { ui.progress.exerciseId = id; }); },
      }, logged.map((id) => h('option', { value: id }, EXERCISES[id].name))),
      icon('down', 16)),
    bodyweight ? null : segmented({
      label: 'Measure', value: metric,
      options: [{ value: 'e1rm', label: 'Est. 1RM' }, { value: 'top', label: 'Top Set' }],
      onChange: (value) => app.view((ui) => { ui.progress.metric = value; }),
    })) : null;

  return chartCard({
    key: 'chart-trend',
    title: 'Lift Trend',
    subtitle: exercise ? `${measure}, by session` : null,
    controls,
    tableOn: view.table.trend,
    onToggleTable: () => app.view((ui) => { ui.progress.table.trend = !ui.progress.table.trend; }),
    empty: points.length ? null : 'Finish a workout to see how a lift is moving.',
    chart: () => lineChart({ points, width, describe: `${exercise.name}: ${measure}, ${points.length} sessions, latest ${points[points.length - 1].valueText}` }),
    table: () => dataTable({
      caption: `${exercise.name}: ${measure} by session`,
      head: ['Date', bodyweight ? 'Reps' : 'lb', 'Sets'],
      rows: [...series].reverse().map((p) => [shortDate(p.at), bodyweight ? String(p.value) : fmtWeight(Math.round(p.value * 10) / 10), setsText(p.sets, bodyweight)]),
    }),
    footnote: !bodyweight && metric === 'e1rm' && points.length
      ? 'Estimated from your best set. Read it as a trend. It is less reliable above about 12 reps.'
      : null,
  });
}

function groupsCard(app, week, width) {
  const { done, planned } = S.weeklyGroupSets(app.doc, week.weekStart);
  const rows = GROUPS.map((group) => ({
    label: group,
    value: done[group] || 0,
    planned: planned[group] || 0,
    detail: `${done[group] || 0} of ${planned[group] || 0} sets`,
  }));
  const total = rows.reduce((n, r) => n + r.value, 0);
  return chartCard({
    key: 'chart-groups',
    title: 'Weekly Sets by Muscle Group',
    subtitle: `Working sets since Monday \u00b7 ${total} done`,
    tableOn: app.ui.progress.table.groups,
    onToggleTable: () => app.view((ui) => { ui.progress.table.groups = !ui.progress.table.groups; }),
    chart: () => barChart({ rows, width, describe: `Working sets this week by muscle group, ${total} in total` }),
    legend: h('div', { class: 'legend' },
      h('span', { class: 'legend-item' }, h('span', { class: 'key key-done' }), 'Done'),
      h('span', { class: 'legend-item' }, h('span', { class: 'key key-plan' }), 'Planned each week')),
    table: () => dataTable({
      caption: 'Working sets this week by muscle group',
      head: ['Muscle group', 'Done', 'Planned'],
      rows: rows.map((r) => [r.label, String(r.value), String(r.planned)]),
    }),
  });
}

function consistencyCard(app, week, width) {
  const weeks = week.weeks.map((w, i) => ({
    count: w.count,
    short: shortDate(dateFromKey(w.start)),
    label: i === week.weeks.length - 1 ? 'This week' : `Week of ${shortDate(dateFromKey(w.start))}`,
    detail: `${w.count} ${w.count === 1 ? 'session' : 'sessions'}`,
  }));
  const met = week.weeks.filter((w) => w.count >= week.target).length;
  return chartCard({
    key: 'chart-weeks',
    title: 'Consistency',
    subtitle: `Last 12 weeks \u00b7 ${met} with all ${week.target} sessions`,
    tableOn: app.ui.progress.table.weeks,
    onToggleTable: () => app.view((ui) => { ui.progress.table.weeks = !ui.progress.table.weeks; }),
    chart: () => weekStrip({ weeks, width, target: week.target, describe: `Sessions per week over the last 12 weeks. ${met} weeks met the target of ${week.target}.` }),
    legend: h('div', { class: 'legend' },
      h('span', { class: 'legend-item' }, 'Sessions'),
      [0, 1, 2, 3, 4].map((n) => h('span', { class: 'legend-item' }, h('span', { class: `key wk-${n}` }), n === 4 ? '4+' : String(n)))),
    table: () => dataTable({
      caption: 'Sessions completed per week',
      head: ['Week starting', 'Sessions'],
      rows: [...week.weeks].reverse().map((w) => [shortDate(dateFromKey(w.start)), String(w.count)]),
    }),
  });
}

function recordsCard(app) {
  const records = S.allRecords(app.doc).reverse().slice(0, 30);
  return section('Records',
    records.length
      ? h('div', { class: 'group' }, records.map((rec) => h('div', { class: 'row' },
        h('span', { class: 'row-lead is-star' }, icon('star', 22)),
        h('span', { class: 'row-text' },
          h('span', { class: 'row-title' }, EXERCISES[rec.exerciseId]?.name || rec.exerciseId),
          h('span', { class: 'row-sub' }, recordText(rec, rec.lo))),
        h('span', { class: 'row-value' }, shortDate(rec.at)))))
      : h('p', { class: 'empty-note is-card' }, 'Records appear from the second time you do an exercise: best estimated 1RM, heaviest weight in the rep range, and most reps at a weight.'));
}

function historyCard(app) {
  const sessions = [...app.doc.sessions].reverse().slice(0, 12);
  if (!sessions.length) return null;
  return section('Recent Workouts',
    h('div', { class: 'group' }, sessions.map((session) => {
      const sum = S.sessionSummary(app.doc, session);
      return h('button', {
        class: 'row is-button', type: 'button', dataset: { action: 'open-session' },
        onclick: () => app.go({ name: 'summary', id: session.id }),
      },
      h('span', { class: 'row-text' },
        h('span', { class: 'row-title' }, dayById(session.dayId)?.name || session.dayId),
        h('span', { class: 'row-sub' }, `${fmtDate(session.startedAt)} \u00b7 ${fmtMinutes(sum.minutes)} \u00b7 ${sum.done} sets`)),
      chevron());
    })));
}

export function progressScreen(app) {
  const week = S.weekOverview(app.doc, app.now());
  const width = app.chartWidth();
  return {
    bar: navBar({ title: 'Progress', large: true }),
    body: [
      titleBar({ title: 'Progress', eyebrow: `${app.doc.sessions.length} ${app.doc.sessions.length === 1 ? 'workout' : 'workouts'} logged` }),
      weekTile(week),
      trendCard(app, width),
      groupsCard(app, week, width),
      consistencyCard(app, week, width),
      recordsCard(app),
      historyCard(app),
    ],
  };
}
