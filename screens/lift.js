/** One lift: where it stands, how it has moved, the best it has been, and every session of it. */

import { h } from '../ui.js';
import * as S from '../session.js';
import * as A from '../analytics.js';
import { EXERCISES, LOAD_LABEL } from '../program.js';
import { fmtDate, fmtNumber, fmtWeight, fmtSigned, lb, setsText, outcomeText, localDateKey } from '../format.js';
import { navBar, section, group, row, tile, outcomeBadge, chevron, note } from './parts.js';
import { liftChartCard, rangeControl } from './progress.js';

const TIMES = '\u00d7';
const DASH = '\u2013';
const shortDate = (value) => fmtDate(value, { day: 'numeric', month: 'short', year: 'numeric' });
const SESSIONS_SHOWN = 60;

function bestsRows(bests, bodyweight) {
  if (bodyweight) {
    return [
      bests.reps ? row({ title: 'Most Reps in a Set', sub: shortDate(bests.reps.at), value: `${bests.reps.reps} reps` }) : null,
      bests.totalReps ? row({ title: 'Most Reps in a Session', sub: shortDate(bests.totalReps.at), value: `${bests.totalReps.value} reps` }) : null,
    ];
  }
  return [
    bests.e1rm ? row({
      title: 'Best Estimated 1RM', sub: `${fmtWeight(bests.e1rm.weight)} ${TIMES} ${bests.e1rm.reps} \u00b7 ${shortDate(bests.e1rm.at)}`,
      value: lb(Math.round(bests.e1rm.value)),
    }) : null,
    bests.heaviest ? row({
      title: 'Heaviest Set', sub: `In the rep range \u00b7 ${shortDate(bests.heaviest.at)}`,
      value: `${lb(bests.heaviest.weight)} ${TIMES} ${bests.heaviest.reps}`,
    }) : null,
    bests.reps ? row({
      title: 'Most Reps in a Set', sub: `At ${lb(bests.reps.weight)} \u00b7 ${shortDate(bests.reps.at)}`,
      value: `${bests.reps.reps} reps`,
    }) : null,
    bests.volume ? row({
      title: 'Most Volume in a Session', sub: shortDate(bests.volume.at),
      value: `${fmtNumber(bests.volume.value)} lb`,
    }) : null,
  ];
}

export function liftScreen(app, route) {
  const exercise = EXERCISES[route.id];
  // The name is at the head of the page; the bar takes it over once that has scrolled away.
  const bar = navBar({ title: exercise ? exercise.name : 'Lift', large: Boolean(exercise), onBack: () => app.back(), backLabel: 'Progress' });
  if (!exercise) return { key: 'lift-none', bar, body: h('div', { class: 'empty' }, 'This exercise is no longer in the program.') };

  const doc = app.doc;
  const range = A.rangeById(app.ui.progress.range);
  const fromKey = A.rangeFrom(range.id, localDateKey(app.now()));
  const lift = A.liftSummary(doc, route.id, fromKey);
  if (!lift) return { key: `lift-${route.id}`, bar, body: h('div', { class: 'empty' }, 'No sessions of this exercise are logged yet.') };

  const bw = lift.bodyweight;
  const unit = bw ? 'reps' : 'lb';
  const figure = (point) => (bw ? String(point.reps) : fmtWeight(Math.round(point.e1rm)));
  const change = lift.change == null ? null : bw ? lift.change : Math.round(lift.change);
  const last = S.lastEntryFor(doc, route.id);
  const sessions = [...A.liftSeries(doc, route.id)].reverse();

  return {
    key: `lift-${route.id}`,
    bar,
    body: [
      h('header', { class: 'detail-head' },
        h('p', { class: 'eyebrow' }, `${exercise.group} \u00b7 ${LOAD_LABEL[exercise.load]}`),
        h('h1', { class: 'detail-title' }, exercise.name),
        last ? h('p', { class: 'detail-next' }, outcomeText(last.entry, exercise)) : null),

      h('div', { class: 'tiles' },
        tile(bw ? 'Latest' : 'Est. 1RM', figure(lift.latest), unit),
        tile('Best', figure(lift.best), unit),
        tile(range.weeks == null ? 'All Time' : range.label, change == null ? DASH : fmtSigned(change), change == null ? null : unit)),

      h('div', { class: 'filter', key: 'filter' }, rangeControl(app)),
      liftChartCard(app, { key: 'chart-lift', title: 'Trend', exerciseId: route.id, width: app.chartWidth(), fromKey }),

      section('Personal Bests', group(bestsRows(A.personalBests(doc, route.id), bw))),

      section(sessions.length === 1 ? '1 Session' : `${sessions.length} Sessions`,
        h('div', { class: 'group' }, sessions.slice(0, SESSIONS_SHOWN).map((point) => h('button', {
          class: 'row is-button', type: 'button', dataset: { action: 'open-session' },
          onclick: () => app.go({ name: 'summary', id: point.sessionId }),
        },
        h('span', { class: 'row-text' },
          h('span', { class: 'row-title' }, fmtDate(point.at, { weekday: 'short', day: 'numeric', month: 'short' })),
          h('span', { class: 'row-sub' }, setsText(point.sets, bw))),
        outcomeBadge(point.outcome),
        chevron()))),
        sessions.length > SESSIONS_SHOWN ? note(`The ${SESSIONS_SHOWN} most recent are shown.`) : null),
    ],
  };
}
