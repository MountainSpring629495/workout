/**
 * Progress: the dashboard of section 12 of the brief, and what stands behind it.
 *
 * It is in four views, so that no one of them is long: an overview of the
 * week and the habit, the lifts, the training load, and the records. They
 * lie side by side: a tap on the control at the top goes to one, and a swipe
 * left or right turns to the next, the page following the finger. Every chart
 * has a tap tooltip and a table, and volume is only ever compared like with
 * like (see analytics.js).
 */

import { h, icon, segmented, lessMotion } from '../ui.js';
import * as S from '../session.js';
import * as A from '../analytics.js';
import { EXERCISES, GROUPS } from '../program.js';
import { fmtDate, fmtMinutes, fmtNumber, fmtWeight, fmtPct, plural, lb, setsText, recordText, dateFromKey, localDateKey } from '../format.js';
import { lineChart, barChart, weekStrip, columnChart, mixBar, sparkline, dataTable, chartCard } from '../charts.js';
import { titleBar, navBar, section, chevron, delta, note } from './parts.js';

const shortDate = (value) => fmtDate(value, { day: 'numeric', month: 'short' });
const round1 = (n) => Math.round(n * 10) / 10;

const VIEWS = [
  { value: 'overview', label: 'Overview' },
  { value: 'lifts', label: 'Lifts' },
  { value: 'training', label: 'Training' },
  { value: 'records', label: 'Records' },
];

/** The period the charts cover. One choice, shared by every chart that has a period. */
export function rangeControl(app) {
  return segmented({
    name: 'range', label: 'Period', value: A.rangeById(app.ui.progress.range).id,
    options: A.RANGES.map((range) => ({ value: range.id, label: range.label })),
    onChange: (id) => app.view((ui) => { ui.progress.range = id; }),
  });
}

const toggleTable = (app, name) => () => app.view((ui) => { ui.progress.table[name] = !ui.progress.table[name]; });

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function kpi(label, value, unit) {
  return h('div', { class: 'kpi' },
    h('span', { class: 'kpi-label' }, label),
    h('span', { class: 'kpi-value' }, value, unit ? h('span', { class: 'kpi-unit' }, ` ${unit}`) : null));
}

/** "2 h 31 min" as figures with their units set smaller. */
function minutesKpi(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return kpi('Time', String(m), 'min');
  return h('div', { class: 'kpi' },
    h('span', { class: 'kpi-label' }, 'Time'),
    h('span', { class: 'kpi-value' }, String(Math.floor(m / 60)), h('span', { class: 'kpi-unit' }, ' h '), String(m % 60), h('span', { class: 'kpi-unit' }, ' min')));
}

function weekTile(week, now) {
  const streak = week.streak === 0 ? 'No streak yet' : `${week.streak}-week streak`;
  const left = Math.max(0, week.target - week.thisWeek);
  return h('section', { class: 'card stat', key: 'stat-week' },
    h('p', { class: 'card-label' }, 'This Week'),
    h('p', { class: 'stat-value' }, h('span', { class: 'stat-num' }, String(week.thisWeek)), ` of ${week.target} ${week.target === 1 ? 'session' : 'sessions'}`),
    h('p', { class: 'stat-sub' }, icon('bolt', 16), streak, left === 0 ? ' \u00b7 week complete' : ` \u00b7 ${left} to go`),
    h('div', { class: 'kpis' },
      kpi('Sets', String(now.sets)),
      minutesKpi(now.minutes),
      kpi('Records', String(now.records))));
}

/** One highlight in words: what it is, and one line of detail. */
function highlightWords(item) {
  const name = EXERCISES[item.exerciseId]?.name;
  switch (item.kind) {
    case 'up':
      return {
        mark: 'up', tone: 'good',
        title: `${name} is up ${fmtPct(item.changePct)} in 4 weeks`,
        text: item.bodyweight ? `Best set ${item.from} to ${item.to} reps` : `Estimated 1RM ${fmtWeight(Math.round(item.from))} to ${lb(Math.round(item.to))}`,
        exerciseId: item.exerciseId,
      };
    case 'held':
      return {
        mark: 'flat', tone: 'quiet',
        title: `${name} has held at ${lb(item.weight)} for ${item.sessions} sessions`,
        text: item.way === 'max' ? 'It is at the heaviest weight you can load, so add reps'
          : item.way === 'step' ? 'The next weight up is too big a jump. Smaller plates would let it move on'
            : item.repGoal ? `It moves up once every set reaches ${item.repGoal} reps` : 'It moves up once every set reaches its rep goal',
        exerciseId: item.exerciseId,
      };
    case 'records':
      return { mark: 'star', tone: 'star', title: `${plural(item.count, 'record')} in the last 30 days`, text: null, view: 'records' };
    default:
      return {
        mark: 'calendar', tone: 'accent',
        title: `${item.kept} of ${item.planned} planned sessions done`,
        text: item.weeks === 1 ? 'Last week' : `Over the last ${item.weeks} whole weeks`,
      };
  }
}

function highlightsCard(app, items) {
  if (!items.length) return null;
  return section('Highlights', h('div', { class: 'group', key: 'highlights' }, items.map((item) => {
    const words = highlightWords(item);
    const open = words.exerciseId
      ? () => app.go({ name: 'lift', id: words.exerciseId })
      : words.view ? () => app.view((ui) => { ui.progress.view = words.view; }) : null;
    const content = [
      h('span', { class: `row-lead insight-mark is-${words.tone}` }, icon(words.mark, 22)),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-title' }, words.title),
        words.text ? h('span', { class: 'row-sub' }, words.text) : null),
      open ? chevron() : null,
    ];
    return open
      ? h('button', { class: 'row is-button insight', type: 'button', dataset: { highlight: item.kind }, onclick: open }, content)
      : h('div', { class: 'row insight', dataset: { highlight: item.kind } }, content);
  })));
}

function statItem(label, value) {
  return h('div', { class: 'stat-item' }, h('span', { class: 'stat-item-value' }, value), h('span', { class: 'stat-item-label' }, label));
}

function consistencyCard(app, week, habit, width) {
  const weeks = week.weeks.map((w, i) => ({
    count: w.count,
    short: shortDate(dateFromKey(w.start)),
    label: i === week.weeks.length - 1 ? 'This week' : `Week of ${shortDate(dateFromKey(w.start))}`,
    detail: `${w.count} ${w.count === 1 ? 'session' : 'sessions'}`,
  }));
  const met = week.weeks.filter((w) => w.count >= week.target).length;
  const weeksText = (n) => (n === 1 ? '1 week' : `${n} weeks`);
  return chartCard({
    key: 'chart-weeks',
    title: 'Consistency',
    subtitle: `Last 12 weeks \u00b7 ${met} with ${week.target === 1 ? 'a session' : `all ${week.target} sessions`}`,
    tableOn: app.ui.progress.table.weeks,
    onToggleTable: toggleTable(app, 'weeks'),
    chart: () => weekStrip({ weeks, width, target: week.target, describe: `Sessions per week over the last 12 weeks. ${met} weeks met the target of ${week.target}.` }),
    legend: [
      h('div', { class: 'legend' },
        h('span', { class: 'legend-item' }, 'Sessions'),
        // Five shades, from no sessions to every session of the program. With four sessions to a week each shade is a number.
        [0, 1, 2, 3, 4].map((n) => h('span', { class: 'legend-item' }, h('span', { class: `key wk-${n}` }),
          week.target === 4 ? (n === 4 ? '4+' : String(n)) : n === 0 ? '0' : n === 4 ? `${week.target}+` : null))),
      h('div', { class: 'stats' },
        statItem('Streak', weeksText(habit.streak)),
        statItem('Longest', weeksText(habit.longest)),
        statItem('A Week', habit.perWeek == null ? '\u2013' : String(round1(habit.perWeek))),
        statItem('Kept', habit.planned ? fmtPct(habit.kept / habit.planned) : '\u2013')),
    ],
    table: () => dataTable({
      caption: 'Sessions completed per week',
      head: ['Week starting', 'Sessions'],
      rows: [...week.weeks].reverse().map((w) => [shortDate(dateFromKey(w.start)), String(w.count)]),
    }),
    footnote: habit.planned
      ? `A Week is sessions per week and Kept is sessions done of those planned, over the last ${habit.weeks === 1 ? 'whole week' : `${habit.weeks} whole weeks`}.`
      : null,
  });
}

function sessionRow(app, session) {
  // Only what the row shows: a summary would work out every record in the log, once for each row.
  const sum = S.sessionBrief(session);
  return h('button', {
    class: 'row is-button', type: 'button', dataset: { action: 'open-session' },
    onclick: () => app.go({ name: 'summary', id: session.id }),
  },
  h('span', { class: 'row-text' },
    h('span', { class: 'row-title' }, S.dayNameOf(app.doc, session)),
    h('span', { class: 'row-sub' }, `${fmtDate(session.startedAt)} \u00b7 ${fmtMinutes(sum.minutes)} \u00b7 ${sum.done} sets`)),
  chevron());
}

const RECENT = 5;

function recentCard(app) {
  const sessions = app.doc.sessions;
  if (!sessions.length) return null;
  return section('Recent Workouts',
    h('div', { class: 'group' },
      [...sessions].reverse().slice(0, RECENT).map((session) => sessionRow(app, session)),
      sessions.length > RECENT
        ? h('button', { class: 'row is-button row-more', type: 'button', dataset: { action: 'all-workouts' }, onclick: () => app.go({ name: 'history' }) },
          h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, `All ${sessions.length} Workouts`)), chevron())
        : null));
}

/* ------------------------------------------------------------------ */
/* Lifts                                                               */
/* ------------------------------------------------------------------ */

/**
 * One lift as a line, by session, with the choice of measure. On the
 * dashboard it also has the choice of exercise; on a lift's own screen the
 * exercise is given.
 */
export function liftChartCard(app, { key, title, exerciseId, logged, width, fromKey }) {
  const doc = app.doc;
  const view = app.ui.progress;
  const exercise = exerciseId ? EXERCISES[exerciseId] : null;
  const bodyweight = exercise?.load === 'bodyweight';
  const metric = exerciseId ? A.measureFor(exerciseId, view.metric) : 'e1rm';
  const measure = A.MEASURES[metric];
  const all = exerciseId ? A.liftSeries(doc, exerciseId) : [];
  const series = fromKey ? all.filter((p) => p.key >= fromKey) : all;

  const text = (v) => (metric === 'reps' ? `${v} reps` : metric === 'volume' ? `${fmtNumber(v)} lb` : lb(round1(v)));
  const short = (v) => (metric === 'reps' ? String(v) : metric === 'volume' ? fmtNumber(v) : fmtWeight(Math.round(v)));
  const points = series.map((p) => ({
    t: Date.parse(p.at),
    value: p[metric],
    valueText: text(p[metric]),
    shortText: short(p[metric]),
    dateText: shortDate(p.at),
    detail: `${shortDate(p.at)} \u00b7 ${setsText(p.sets, bodyweight)}`,
  }));

  const picker = exercise && logged ? h('label', { class: 'select' },
    h('span', { class: 'sr-only' }, 'Exercise'),
    h('select', {
      value: exerciseId, 'aria-label': 'Exercise',
      onchange: (event) => { const id = event.currentTarget.value; app.view((ui) => { ui.progress.exerciseId = id; }); },
    }, logged.map((id) => h('option', { value: id }, EXERCISES[id].name))),
    icon('down', 16)) : null;
  const measures = exercise && !bodyweight ? segmented({
    name: 'measure', label: 'Measure', value: metric,
    options: ['e1rm', 'top', 'volume'].map((id) => ({ value: id, label: A.MEASURES[id].label })),
    onChange: (value) => app.view((ui) => { ui.progress.metric = value; }),
  }) : null;
  // A bodyweight exercise on its own screen has nothing to choose, and then there is no row of controls at all.
  const controls = picker || measures ? h('div', { class: 'chart-controls' }, picker, measures) : null;

  let empty = null;
  if (!exercise) empty = 'Finish a workout to see how a lift is moving.';
  else if (!points.length) empty = 'No sessions in this period. Choose a longer one.';

  let footnote = null;
  if (points.length && metric === 'e1rm') footnote = 'Estimated from your best set. Read it as a trend. It is less reliable above about 12 reps.';
  if (points.length && metric === 'volume') footnote = 'Weight times reps over every set of this lift in the session.';

  return chartCard({
    key,
    title,
    subtitle: exercise ? `${measure.title}, by session` : null,
    controls,
    tableOn: view.table[key],
    onToggleTable: toggleTable(app, key),
    empty,
    chart: () => lineChart({ points, width, describe: `${exercise.name}: ${measure.title}, ${plural(points.length, 'session')}, latest ${points[points.length - 1].valueText}` }),
    table: () => dataTable({
      caption: `${exercise.name}: ${measure.title} by session`,
      head: ['Date', metric === 'reps' ? 'Reps' : 'lb', 'Sets'],
      rows: [...series].reverse().map((p) => [shortDate(p.at), metric === 'reps' ? String(p.reps) : metric === 'volume' ? fmtNumber(p.volume) : fmtWeight(round1(p[metric])), setsText(p.sets, bodyweight)]),
    }),
    footnote,
  });
}

const STATUS_WORDS = {
  new: () => 'One session so far',
  up: (lift) => (lift.bodyweight ? 'Top of the range reached' : 'Stepped up last session'),
  deload: () => 'Stepped back to build up again',
  held: (lift) => `No step up in ${lift.held} sessions`,
  steady: () => 'Building reps',
};

function liftRow(app, lift) {
  const exercise = EXERCISES[lift.exerciseId];
  const value = lift.bodyweight ? `${lift.latest.reps} reps` : lb(Math.round(lift.latest.e1rm));
  const change = lift.change == null ? null : lift.bodyweight ? lift.change : Math.round(lift.change);
  return h('button', {
    class: 'row is-button lift', type: 'button', key: `lift-${lift.exerciseId}`,
    dataset: { action: 'open-lift', exercise: lift.exerciseId, status: lift.status },
    onclick: () => app.go({ name: 'lift', id: lift.exerciseId }),
  },
  h('span', { class: 'row-text' },
    h('span', { class: 'row-title' }, exercise.name),
    h('span', { class: 'row-sub' }, STATUS_WORDS[lift.status](lift))),
  h('span', { class: 'lift-spark' }, sparkline({ values: lift.spark, width: 56, height: 26 })),
  h('span', { class: 'lift-figure' },
    h('span', { class: 'lift-value' }, value),
    delta(change)),
  chevron());
}

function liftsList(app, fromKey) {
  const lifts = A.liftsOverview(app.doc, fromKey);
  if (!lifts.length) return null;
  const range = A.rangeById(app.ui.progress.range);
  const since = range.weeks == null ? 'since the first session' : `over the last ${range.words}`;
  return section('All Lifts',
    h('div', { class: 'group', key: 'lifts' }, lifts.map((lift) => liftRow(app, lift))),
    note(`Each shows its latest estimated 1RM, or reps for a bodyweight exercise, and how far that has moved ${since}.`));
}

function liftsView(app, width, fromKey) {
  const view = app.ui.progress;
  const logged = A.loggedExercises(app.doc);
  const exerciseId = logged.includes(view.exerciseId) ? view.exerciseId : logged[0] || null;
  return [
    logged.length ? h('div', { class: 'filter', key: 'filter' }, rangeControl(app)) : null,
    liftChartCard(app, { key: 'chart-trend', title: 'Lift Trend', exerciseId, logged: logged.length ? logged : null, width, fromKey }),
    liftsList(app, fromKey),
  ];
}

/* ------------------------------------------------------------------ */
/* Training                                                            */
/* ------------------------------------------------------------------ */

function volumeCard(app, width, fromKey) {
  const doc = app.doc;
  const view = app.ui.progress;
  const dayId = S.inProgram(doc, view.dayId) ? view.dayId : A.latestDayId(doc);
  const day = S.dayById(doc, dayId);
  const days = S.daysOf(doc);
  // Up to four short names fit side by side. More days than that, or longer names, are chosen from a list.
  const wide = days.length > 4 || days.reduce((n, d) => n + d.name.length, 0) > 30;
  const all = A.dayVolumeSeries(doc, dayId);
  const series = fromKey ? all.filter((p) => p.key >= fromKey) : all;
  const points = series.map((p) => ({
    t: Date.parse(p.at),
    value: p.volume,
    valueText: `${fmtNumber(p.volume)} lb`,
    shortText: fmtNumber(p.volume),
    dateText: shortDate(p.at),
    detail: `${shortDate(p.at)} \u00b7 ${p.sets} sets \u00b7 ${fmtMinutes(p.minutes)}`,
  }));

  let footnote = null;
  if (all.length >= 2) {
    const [before, latest] = all.slice(-2);
    const change = before.volume > 0 ? (latest.volume - before.volume) / before.volume : null;
    const pct = change == null ? null : Math.round(Math.abs(change) * 100);
    footnote = pct == null ? null
      : pct === 0 ? `The latest ${day.name} is level with the one before it.`
        : `The latest ${day.name} is ${change > 0 ? 'up' : 'down'} ${pct}% on the one before it.`;
  }

  return chartCard({
    key: 'chart-volume',
    title: 'Workout Volume',
    subtitle: 'Weight \u00d7 reps, each workout against its own earlier sessions',
    controls: h('div', { class: 'chart-controls' }, wide
      ? h('label', { class: 'select', dataset: { select: 'day' } },
        h('span', { class: 'sr-only' }, 'Workout'),
        h('select', {
          value: dayId, 'aria-label': 'Workout',
          onchange: (event) => { const id = event.currentTarget.value; app.view((ui) => { ui.progress.dayId = id; }); },
        }, days.map((d) => h('option', { value: d.id }, d.name))),
        icon('down', 16))
      : segmented({
        name: 'day', label: 'Workout', value: dayId,
        options: days.map((d) => ({ value: d.id, label: d.name })),
        onChange: (id) => app.view((ui) => { ui.progress.dayId = id; }),
      })),
    tableOn: view.table.volume,
    onToggleTable: toggleTable(app, 'volume'),
    empty: points.length ? null : all.length ? `No ${day.name} in this period. Choose a longer one.` : `No ${day.name} logged yet.`,
    chart: () => lineChart({ points, width, describe: `${day.name}: volume per session, ${plural(points.length, 'session')}, latest ${points[points.length - 1].valueText}` }),
    table: () => dataTable({
      caption: `${day.name}: volume per session`,
      head: ['Date', 'Volume, lb', 'Sets', 'Time'],
      rows: [...series].reverse().map((p) => [shortDate(p.at), fmtNumber(p.volume), String(p.sets), fmtMinutes(p.minutes)]),
    }),
    footnote,
  });
}

function groupsCard(app, week, width) {
  const { done, planned } = S.weeklyGroupSets(app.doc, week.weekStart);
  // A group the program gives no sets to is listed only in a week when something was done for it anyway.
  const rows = GROUPS.filter((group) => (planned[group] || 0) > 0 || (done[group] || 0) > 0).map((group) => ({
    label: group,
    value: done[group] || 0,
    planned: planned[group] || 0,
    // "4 of 0" would read as a mistake: sets done for a group the program does not plan are just counted.
    detail: planned[group] ? `${done[group] || 0} of ${planned[group]} sets` : `${plural(done[group] || 0, 'set')}, none planned`,
  }));
  const total = rows.reduce((n, r) => n + r.value, 0);
  return chartCard({
    key: 'chart-groups',
    title: 'Weekly Sets by Muscle Group',
    subtitle: `Working sets since Monday \u00b7 ${total} done`,
    tableOn: app.ui.progress.table.groups,
    onToggleTable: toggleTable(app, 'groups'),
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

function loadCard(app, todayKey, width) {
  const view = app.ui.progress;
  const measure = view.load === 'minutes' ? 'minutes' : 'sets';
  const weeks = A.weeklyTotals(app.doc, todayKey, 12);
  const words = (v) => (measure === 'minutes' ? fmtMinutes(v) : plural(v, 'set'));
  const bars = weeks.map((w) => ({
    value: w[measure],
    part: w.current,
    label: w.current ? 'This week so far' : `Week of ${shortDate(dateFromKey(w.start))}`,
    detail: words(w[measure]),
  }));
  const any = weeks.some((w) => w.sessions > 0);
  return chartCard({
    key: 'chart-load',
    title: 'Weekly Training',
    subtitle: measure === 'minutes' ? 'Minutes trained per week, last 12 weeks' : 'Working sets per week, last 12 weeks',
    controls: h('div', { class: 'chart-controls' }, segmented({
      name: 'load', label: 'Measure', value: measure,
      options: [{ value: 'sets', label: 'Sets' }, { value: 'minutes', label: 'Minutes' }],
      onChange: (value) => app.view((ui) => { ui.progress.load = value; }),
    })),
    tableOn: view.table.load,
    onToggleTable: toggleTable(app, 'load'),
    empty: any ? null : 'Finish a workout to see your weeks build up.',
    chart: () => columnChart({
      bars, width, first: shortDate(dateFromKey(weeks[0].start)), last: 'This week',
      describe: `${measure === 'minutes' ? 'Minutes trained' : 'Working sets'} per week over the last 12 weeks. This week so far: ${words(weeks[weeks.length - 1][measure])}.`,
    }),
    legend: h('div', { class: 'legend' },
      h('span', { class: 'legend-item' }, h('span', { class: 'key key-done' }), 'A whole week'),
      h('span', { class: 'legend-item' }, h('span', { class: 'key key-part' }), 'This week so far')),
    table: () => dataTable({
      caption: 'Sessions, working sets and time per week',
      head: ['Week starting', 'Sessions', 'Sets', 'Time'],
      rows: [...weeks].reverse().map((w) => [shortDate(dateFromKey(w.start)), String(w.sessions), String(w.sets), fmtMinutes(w.minutes)]),
    }),
  });
}

const OUTCOME_PARTS = [
  { key: 'progress', label: 'Step Up', mark: 'up' },
  { key: 'hold', label: 'Hold', mark: 'flat' },
  { key: 'miss', label: 'Miss', mark: 'drop' },
];

function outcomesCard(app, width, fromKey) {
  const mix = A.outcomeMix(app.doc, fromKey);
  const range = A.rangeById(app.ui.progress.range);
  const share = (n) => (mix.total ? fmtPct(n / mix.total) : '0%');
  const parts = OUTCOME_PARTS.map((part) => ({ ...part, value: mix[part.key], detail: `${mix[part.key]} of ${mix.total} \u00b7 ${share(mix[part.key])}` }));
  return chartCard({
    key: 'chart-outcomes',
    title: 'Results',
    subtitle: mix.total ? `How ${plural(mix.total, 'exercise')} ended, ${range.weeks == null ? 'all time' : `last ${range.words}`}` : null,
    tableOn: app.ui.progress.table.outcomes,
    onToggleTable: toggleTable(app, 'outcomes'),
    empty: mix.total ? null : 'Results appear from the second time you do an exercise.',
    chart: () => mixBar({ parts, width, describe: `${mix.progress} steps up, ${mix.hold} holds and ${mix.miss} misses, of ${mix.total} exercises` }),
    legend: h('div', { class: 'legend is-outcomes' }, parts.map((part) => h('span', { class: `legend-item outcome is-${part.key}`, dataset: { outcome: part.key } },
      icon(part.mark, 14), h('strong', null, String(part.value)), part.label))),
    table: () => dataTable({
      caption: 'How exercises ended',
      head: ['Result', 'Exercises', 'Share'],
      rows: parts.map((part) => [part.label, String(part.value), share(part.value)]),
    }),
    footnote: mix.total ? 'A step up means every set met its rep goal, so the next session is heavier. The first session of an exercise is left out.' : null,
  });
}

function trainingView(app, week, todayKey, width, fromKey) {
  return [
    app.doc.sessions.length ? h('div', { class: 'filter', key: 'filter' }, rangeControl(app)) : null,
    volumeCard(app, width, fromKey),
    outcomesCard(app, width, fromKey),
    groupsCard(app, week, width),
    loadCard(app, todayKey, width),
  ];
}

/* ------------------------------------------------------------------ */
/* Records                                                             */
/* ------------------------------------------------------------------ */

const RECORDS_SHOWN = 60;

function recordsView(app, records, todayKey) {
  if (!records.length) {
    return h('p', { class: 'empty-note is-card', key: 'records-none' }, 'Records appear from the second time you do an exercise: best estimated 1RM, heaviest weight in the rep range, and most reps at a weight.');
  }
  const since = A.rangeFrom('4w', todayKey);
  const lately = records.filter((rec) => localDateKey(rec.at) >= since).length;
  const latest = [...records].reverse().slice(0, RECORDS_SHOWN);
  return [
    h('p', { class: 'view-lead', key: 'records-lead' }, `${plural(records.length, 'record')} so far, ${lately} in the last 4 weeks. Most recent first.`),
    h('div', { class: 'group', key: 'records' }, latest.map((rec) => h('div', { class: 'row' },
      h('span', { class: 'row-lead is-star' }, icon('star', 22)),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-title' }, EXERCISES[rec.exerciseId]?.name || rec.exerciseId),
        h('span', { class: 'row-sub' }, recordText(rec, rec.lo))),
      h('span', { class: 'row-value' }, shortDate(rec.at))))),
    records.length > RECORDS_SHOWN ? note(`The ${RECORDS_SHOWN} most recent are shown. Every lift keeps its own bests on its screen under Lifts.`) : null,
  ];
}

/* ------------------------------------------------------------------ */
/* The tab, and the list of every workout                              */
/* ------------------------------------------------------------------ */

/*
 * Turning from one view to the next with a finger.
 *
 * Only the view that is open is on the page until a sideways drag begins.
 * Then its neighbours are drawn beside it and the three move together with
 * the finger. Let go and the nearest one settles into place. A drag that
 * starts on a chart is left to the chart, which is stroked along to read it,
 * and one that goes up or down is the page scrolling.
 */
const GAP = 16;
const turn = { state: 'idle', pointer: null, x: 0, y: 0, dx: 0, width: 1, speed: 0, at: 0, last: 0, to: 0, token: 0 };

/** For the tests: where a turn of the page stands. */
export const pagerState = () => turn.state;

/** Forget a turn of the page that was under way: the screen it was on has been left. */
export function resetPager() {
  if (turn.state !== 'idle') Object.assign(turn, { state: 'idle', pointer: null, dx: 0, token: turn.token + 1 });
}

function place(pager) {
  const track = pager.firstElementChild;
  if (track) track.style.transform = `translateX(${turn.dx}px)`;
  const views = document.querySelector('.views');
  if (views) views.style.setProperty('--drag', String(-turn.dx / turn.width));
}

function pagerHandlers(app, index) {
  const lastIndex = VIEWS.length - 1;

  const commit = (token) => {
    if (token !== turn.token || turn.state !== 'settle') return;
    const to = turn.to;
    Object.assign(turn, { state: 'idle', pointer: null, dx: 0 });
    app.view((ui) => { ui.progress.view = VIEWS[to].value; });
  };

  const finish = (event, cancelled) => {
    if (event.pointerId !== turn.pointer) return;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* it was never held */ }
    if (turn.state !== 'drag') { Object.assign(turn, { state: 'idle', pointer: null }); return; }
    const way = turn.dx < 0 ? 1 : -1;
    // A flick is a finger still moving as it lifts. One that moved and then rested has no speed left.
    const speed = event.timeStamp - turn.last > 90 ? 0 : turn.speed;
    const far = Math.abs(turn.dx) > turn.width * 0.28 || (Math.abs(speed) > 0.45 && Math.sign(speed) === Math.sign(turn.dx));
    const to = !cancelled && far && index + way >= 0 && index + way <= lastIndex ? index + way : index;
    const token = turn.token + 1;
    Object.assign(turn, { state: 'settle', to, token, dx: to === index ? 0 : -way * turn.width });
    // Drawn again, the page slides the rest of the way; when it gets there the view it shows becomes the open one.
    app.render();
    setTimeout(() => commit(token), lessMotion() ? 0 : 460);
  };

  return {
    onpointerdown: (event) => {
      // A press that was never followed up (a mouse let go off the page) is forgotten when the next one comes.
      if (turn.state === 'watch') Object.assign(turn, { state: 'idle', pointer: null });
      if (turn.state !== 'idle' || event.button > 0 || event.isPrimary === false) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && target.closest('.plot, .table-wrap, .segmented, .select, input')) return;
      Object.assign(turn, {
        state: 'watch', pointer: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, speed: 0,
        at: event.clientX, last: event.timeStamp, width: event.currentTarget.clientWidth + GAP,
      });
    },
    onpointermove: (event) => {
      if (event.pointerId !== turn.pointer) return;
      // A mouse that moves with no button held is not dragging anything, whatever it did before.
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        if (turn.state === 'drag') finish(event, true); else Object.assign(turn, { state: 'idle', pointer: null });
        return;
      }
      if (turn.state === 'watch') {
        const dx = event.clientX - turn.x;
        const dy = event.clientY - turn.y;
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) { Object.assign(turn, { state: 'idle', pointer: null }); return; }
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        // It is a turn of the page. It starts from here, so the page does not jump to the finger.
        Object.assign(turn, { state: 'drag', x: event.clientX });
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not a pointer that can be held */ }
        app.render();
      }
      if (turn.state !== 'drag') return;
      let dx = event.clientX - turn.x;
      // Nothing lies that way: it gives a little, and comes back.
      if ((dx > 0 && index === 0) || (dx < 0 && index === lastIndex)) dx *= 0.28;
      const dt = event.timeStamp - turn.last;
      if (dt > 0) turn.speed = (event.clientX - turn.at) / dt;
      Object.assign(turn, { dx, at: event.clientX, last: event.timeStamp });
      place(event.currentTarget);
    },
    onpointerup: (event) => finish(event, false),
    onpointercancel: (event) => finish(event, true),
    onlostpointercapture: (event) => { if (turn.state === 'drag') finish(event, true); },
    ontransitionend: (event) => {
      if (turn.state === 'settle' && event.target === event.currentTarget.firstElementChild && event.propertyName === 'transform') commit(turn.token);
    },
  };
}

export function progressScreen(app) {
  const doc = app.doc;
  const now = app.now();
  const todayKey = localDateKey(now);
  const week = S.weekOverview(doc, now);
  const width = app.chartWidth();
  const view = VIEWS.some((v) => v.value === app.ui.progress.view) ? app.ui.progress.view : 'overview';
  const index = VIEWS.findIndex((v) => v.value === view);
  const fromKey = A.rangeFrom(app.ui.progress.range, todayKey);
  const records = S.allRecords(doc);

  const contentOf = (id) => {
    if (id === 'lifts') return liftsView(app, width, fromKey);
    if (id === 'training') return trainingView(app, week, todayKey, width, fromKey);
    if (id === 'records') return recordsView(app, records, todayKey);
    return [
      weekTile(week, A.thisWeek(doc, todayKey, records)),
      highlightsCard(app, A.highlights(doc, todayKey, records)),
      consistencyCard(app, week, A.consistency(doc, todayKey), width),
      recentCard(app),
    ];
  };

  // While the page is being turned, the views on either side are there too, out of reach of everything but the eye.
  const turning = turn.state === 'drag' || turn.state === 'settle';
  const beside = (at, where) => (turning && VIEWS[at]
    ? h('div', { class: `view view-${VIEWS[at].value} is-${where}`, key: `view-${VIEWS[at].value}`, 'aria-hidden': 'true', inert: true }, contentOf(VIEWS[at].value))
    : null);

  return {
    bar: navBar({ title: 'Progress', large: true }),
    body: [
      titleBar({ title: 'Progress', eyebrow: `${doc.sessions.length} ${doc.sessions.length === 1 ? 'workout' : 'workouts'} logged` }),
      h('div', {
        class: `views${turn.state === 'drag' ? ' is-dragging' : ''}`, key: 'views',
        style: { '--drag': turning ? String(-turn.dx / turn.width) : '0' },
      }, segmented({
        name: 'view', label: 'Progress view', value: view, options: VIEWS,
        // A tap on the control always works, bar while a turn of the page is in the hand or settling.
        onChange: (value) => {
          if (turn.state === 'drag' || turn.state === 'settle') return;
          resetPager();
          app.view((ui) => { ui.progress.view = value; });
        },
      })),
      h('div', { class: `pager${turn.state === 'settle' ? ' is-settling' : ''}${turn.state === 'drag' ? ' is-dragging' : ''}`, key: 'pager', ...pagerHandlers(app, index) },
        h('div', { class: 'pager-track', style: turning ? { transform: `translateX(${turn.dx}px)` } : null },
          beside(index - 1, 'prev'),
          h('div', { class: `view view-${view}`, key: `view-${view}` }, contentOf(view)),
          beside(index + 1, 'next'))),
    ],
  };
}

/** Every workout in the log, most recent first, by month. */
export function historyScreen(app) {
  const groups = [];
  for (const session of [...app.doc.sessions].reverse()) {
    const month = fmtDate(session.startedAt, { month: 'long', year: 'numeric' });
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.sessions.push(session); else groups.push({ month, sessions: [session] });
  }
  return {
    key: 'history',
    bar: navBar({ title: 'Workouts', onBack: () => app.back(), backLabel: 'Progress' }),
    body: groups.length
      ? groups.map((group) => section(group.month, h('div', { class: 'group' }, group.sessions.map((session) => sessionRow(app, session)))))
      : h('div', { class: 'empty' }, 'No workouts logged yet.'),
  };
}
