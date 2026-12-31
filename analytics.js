/**
 * Figures for the Progress screens, worked out from the log. Pure: no DOM, no
 * storage and no clock. The day it is today is passed in as a date key
 * ("YYYY-MM-DD"), as everywhere in the engine.
 *
 * One rule from the brief runs through all of it (rule 13): weight times reps
 * is only ever compared like with like. A lift is compared with the same
 * lift, and a workout with earlier workouts of the same day. Bar weight and
 * stack weight are never added into one total and then compared.
 */

import * as E from './engine.js';
import { EXERCISES } from './program.js';
import { localDateKey } from './format.js';
import { loggedExercises, daysOf, weeklyTarget } from './session.js';

/** Exercises with at least one logged set: those of the program followed first, then the rest, including lifts no program has any longer. */
export { loggedExercises };

const isBodyweight = (exerciseId) => EXERCISES[exerciseId]?.load === 'bodyweight';
const round2 = (n) => Math.round(n * 100) / 100;

/* ------------------------------------------------------------------ */
/* Ranges                                                              */
/* ------------------------------------------------------------------ */

/** The stretches of time the charts can be set to. */
export const RANGES = [
  { id: '4w', label: '4 Weeks', words: '4 weeks', weeks: 4 },
  { id: '12w', label: '12 Weeks', words: '12 weeks', weeks: 12 },
  { id: 'all', label: 'All Time', words: 'all time', weeks: null },
];

export const rangeById = (id) => RANGES.find((range) => range.id === id) || RANGES[1];

/** The first day a range takes in, or null when it takes in everything. */
export function rangeFrom(rangeId, todayKey) {
  const { weeks } = rangeById(rangeId);
  return weeks == null ? null : E.addDays(todayKey, 1 - weeks * 7);
}

/* ------------------------------------------------------------------ */
/* One lift over time                                                  */
/* ------------------------------------------------------------------ */

/**
 * One point per session in which the exercise was logged, oldest first.
 *   e1rm      best estimated 1RM of the session (rule 10)
 *   top       heaviest weight lifted, and topReps the most reps done at it
 *   volume    weight x reps over the sets of this exercise
 *   reps      most reps in one set; totalReps over all of them
 */
export function liftSeries(doc, exerciseId) {
  const out = [];
  for (const session of doc.sessions) {
    const entry = session.entries.find((e) => e.exerciseId === exerciseId && e.sets.length);
    if (!entry) continue;
    const top = Math.max(...entry.sets.map((s) => s.weight));
    out.push({
      at: session.startedAt,
      key: localDateKey(session.startedAt),
      sessionId: session.id,
      sets: entry.sets,
      outcome: entry.outcome,
      deload: Boolean(entry.deload),
      // Why a hold cannot become a step up by adding reps: nothing heavier can be loaded, or the next weight is too far off.
      atMax: Boolean(entry.atMax),
      stepTooLarge: Boolean(entry.stepTooLarge),
      repGoal: entry.repGoal ?? null,
      nextTarget: entry.nextTarget ?? null,
      lo: entry.prescribed.lo,
      e1rm: E.bestEstimate1RM(entry.sets),
      top,
      topReps: Math.max(...entry.sets.filter((s) => s.weight === top).map((s) => s.reps)),
      volume: round2(E.setVolume(entry.sets)),
      reps: Math.max(...entry.sets.map((s) => s.reps)),
      totalReps: entry.sets.reduce((n, s) => n + s.reps, 0),
    });
  }
  return out;
}

/** The measures a lift can be charted by. A bodyweight exercise has reps only. */
export const MEASURES = {
  e1rm: { id: 'e1rm', label: 'Est. 1RM', title: 'Best estimated 1RM, lb', unit: 'lb' },
  top: { id: 'top', label: 'Top Set', title: 'Top-set weight, lb', unit: 'lb' },
  volume: { id: 'volume', label: 'Volume', title: 'Volume (weight \u00d7 reps), lb', unit: 'lb' },
  reps: { id: 'reps', label: 'Reps', title: 'Most reps in a set', unit: 'reps' },
};

/** The measure a lift is really charted by, given the one asked for. */
export function measureFor(exerciseId, wanted) {
  if (isBodyweight(exerciseId)) return 'reps';
  return wanted === 'top' || wanted === 'volume' ? wanted : 'e1rm';
}

/**
 * Where a lift stands, and how far it has moved since the start of a range.
 *
 * The move is from the first session in the range to the latest. With one
 * session in the range it is from the session before the range; with none,
 * or with no earlier session to measure from, there is no move to report.
 */
export function liftSummary(doc, exerciseId, fromKey = null) {
  const all = liftSeries(doc, exerciseId);
  if (!all.length) return null;
  const bodyweight = isBodyweight(exerciseId);
  const measure = bodyweight ? 'reps' : 'e1rm';
  const inRange = fromKey ? all.filter((p) => p.key >= fromKey) : all;
  const latest = all[all.length - 1];

  let base = null;
  if (inRange.length >= 2) base = inRange[0];
  else if (inRange.length === 1) base = all[all.length - 2] || null;
  const change = base ? round2(latest[measure] - base[measure]) : null;
  const changePct = base && base[measure] > 0 ? change / base[measure] : null;

  let best = all[0];
  for (const p of all) if (p[measure] > best[measure]) best = p;

  // How many sessions in a row, counting back from the latest, ended without a step up,
  // and how many of those were at the weight the lift is at now. After a step back the two differ.
  const stepped = (p) => p.outcome === 'progress' || p.outcome === 'top';
  let held = 0;
  for (let i = all.length - 1; i >= 0 && !stepped(all[i]); i--) held++;
  let heldAt = 0;
  for (let i = all.length - 1; i >= 0 && !stepped(all[i]) && all[i].top === latest.top; i--) heldAt++;

  // A bodyweight exercise has no weight to be held at: until it reaches the top of its range it is building reps.
  let status = 'steady';
  if (all.length === 1) status = 'new';
  else if (stepped(latest)) status = 'up';
  else if (latest.deload) status = 'deload';
  else if (!bodyweight && held >= 3) status = 'held';

  const shown = inRange.length >= 2 ? inRange : all.slice(-6);
  return {
    exerciseId, bodyweight, measure,
    sessions: all.length,
    sessionsInRange: inRange.length,
    latest, base, change, changePct, best, held, heldAt, status,
    spark: shown.slice(-16).map((p) => p[measure]),
  };
}

/** Every logged lift with where it stands, in program order. */
export function liftsOverview(doc, fromKey = null) {
  return loggedExercises(doc).map((id) => liftSummary(doc, id, fromKey)).filter(Boolean);
}

/**
 * The best a lift has ever been, each with the session it was set in.
 *   e1rm      best estimated 1RM, and the set it comes from
 *   heaviest  heaviest weight for at least the bottom of the rep range
 *   reps      most reps in one set
 *   volume    most weight x reps in one session
 */
export function personalBests(doc, exerciseId) {
  const all = liftSeries(doc, exerciseId);
  if (!all.length) return null;
  const bodyweight = isBodyweight(exerciseId);
  const bests = { e1rm: null, heaviest: null, reps: null, volume: null, totalReps: null };
  for (const p of all) {
    for (const set of p.sets) {
      if (!(set.reps >= 1)) continue;
      if (!bests.reps || set.reps > bests.reps.reps || (set.reps === bests.reps.reps && set.weight > bests.reps.weight)) bests.reps = { reps: set.reps, weight: set.weight, at: p.at };
      if (bodyweight) continue;
      const value = E.estimate1RM(set.weight, set.reps);
      if (!bests.e1rm || value > bests.e1rm.value) bests.e1rm = { value, weight: set.weight, reps: set.reps, at: p.at };
      if (set.reps >= p.lo && (!bests.heaviest || set.weight > bests.heaviest.weight || (set.weight === bests.heaviest.weight && set.reps > bests.heaviest.reps))) {
        bests.heaviest = { weight: set.weight, reps: set.reps, at: p.at };
      }
    }
    if (!bodyweight && (!bests.volume || p.volume > bests.volume.value)) bests.volume = { value: p.volume, at: p.at };
    if (bodyweight && (!bests.totalReps || p.totalReps > bests.totalReps.value)) bests.totalReps = { value: p.totalReps, at: p.at };
  }
  return bests;
}

/* ------------------------------------------------------------------ */
/* Workouts of one day over time                                       */
/* ------------------------------------------------------------------ */

const minutesOf = (session) => {
  const span = Date.parse(session.finishedAt) - Date.parse(session.startedAt);
  // A workout left open overnight is not six hours of training.
  return Number.isFinite(span) && span > 0 ? Math.min(240, Math.max(1, Math.round(span / 60000))) : 0;
};

/**
 * The workout day to show first: the day of the latest workout that belongs to
 * the program the phone follows, and otherwise that program's first day. The
 * log may hold days of another program, or of another version of this one.
 */
export function latestDayId(doc) {
  const days = daysOf(doc);
  for (let i = doc.sessions.length - 1; i >= 0; i--) {
    if (days.some((day) => day.id === doc.sessions[i].dayId)) return doc.sessions[i].dayId;
  }
  return days[0].id;
}

/** One point per session of a day of the program, oldest first: its volume, sets and length. */
export function dayVolumeSeries(doc, dayId) {
  return doc.sessions.filter((s) => s.dayId === dayId).map((session) => ({
    at: session.startedAt,
    key: localDateKey(session.startedAt),
    sessionId: session.id,
    volume: round2(E.sessionVolume(session)),
    sets: session.entries.reduce((n, e) => n + e.sets.length, 0),
    minutes: minutesOf(session),
  }));
}

/* ------------------------------------------------------------------ */
/* Weeks                                                               */
/* ------------------------------------------------------------------ */

/** Sessions, working sets and minutes per week for the last `weeksBack` weeks, oldest first. */
export function weeklyTotals(doc, todayKey, weeksBack = 12) {
  const current = E.weekStart(todayKey);
  const byWeek = new Map();
  for (const session of doc.sessions) {
    const start = E.weekStart(localDateKey(session.startedAt));
    const week = byWeek.get(start) || { sessions: 0, sets: 0, minutes: 0 };
    week.sessions += 1;
    week.sets += session.entries.reduce((n, e) => n + e.sets.length, 0);
    week.minutes += minutesOf(session);
    byWeek.set(start, week);
  }
  const out = [];
  for (let i = weeksBack - 1; i >= 0; i--) {
    const start = E.addDays(current, -7 * i);
    out.push({ start, current: i === 0, ...(byWeek.get(start) || { sessions: 0, sets: 0, minutes: 0 }) });
  }
  return out;
}

/** This week so far: working sets, minutes trained and records set. */
export function thisWeek(doc, todayKey, records = []) {
  const start = E.weekStart(todayKey);
  const week = weeklyTotals(doc, todayKey, 1)[0];
  return {
    start,
    sessions: week.sessions,
    sets: week.sets,
    minutes: week.minutes,
    records: records.filter((r) => E.weekStart(localDateKey(r.at)) === start).length,
  };
}

/** Sessions in each week that has any, by the day the week starts. */
function sessionsByWeek(keys) {
  const counts = new Map();
  for (const key of keys) {
    const start = E.weekStart(key);
    counts.set(start, (counts.get(start) || 0) + 1);
  }
  return counts;
}

/**
 * The whole weeks behind us, `most` at the most: how many there are, the
 * sessions done in them, and how many of those count toward the plan (no more
 * than the target in any one week).
 *
 * A week is counted only when all of it came after training began. The week
 * of the very first workout counts if that workout was on its Monday;
 * otherwise it is left out, because nobody plans four sessions for the last
 * two days of a week. The week in progress is never counted.
 */
function wholeWeeks(doc, todayKey, most, target = weeklyTarget(doc)) {
  const keys = doc.sessions.map((s) => localDateKey(s.startedAt));
  if (!keys.length) return { weeks: 0, done: 0, kept: 0 };
  const firstDay = keys.reduce((a, b) => (b < a ? b : a));
  const counts = sessionsByWeek(keys);
  let weeks = 0;
  let done = 0;
  let kept = 0;
  for (let w = E.addDays(E.weekStart(todayKey), -7); w >= firstDay && weeks < most; w = E.addDays(w, -7)) {
    weeks++;
    const count = counts.get(w) || 0;
    done += count;
    kept += Math.min(count, target);
  }
  return { weeks, done, kept };
}

/**
 * How regular the training has been.
 *   streak        weeks in a row that met the target, as on Today (rule 12)
 *   longest       the longest such run there has been
 *   weeks         whole weeks since training began, twelve at most (see wholeWeeks)
 *   kept, planned sessions done in those weeks (no more than the target counts in any one) and sessions planned
 *   perWeek       sessions a week over those weeks
 * With no whole week behind it yet, kept, planned and perWeek are null.
 */
export function consistency(doc, todayKey, target = weeklyTarget(doc)) {
  const keys = doc.sessions.map((s) => localDateKey(s.startedAt));
  const stats = E.weekStats(keys, todayKey, target, 12);
  if (!keys.length) return { streak: 0, longest: 0, weeks: 0, kept: null, planned: null, perWeek: null };

  const counts = sessionsByWeek(keys);
  const current = E.weekStart(todayKey);
  const first = [...counts.keys()].sort()[0];

  let longest = 0;
  let run = 0;
  for (let w = first; w <= current; w = E.addDays(w, 7)) {
    const met = (counts.get(w) || 0) >= target;
    // The week in progress cannot break a run before it is over.
    if (met) run++; else if (w !== current) run = 0;
    longest = Math.max(longest, run);
  }

  const { weeks, done, kept } = wholeWeeks(doc, todayKey, 12, target);
  return {
    streak: stats.streak,
    longest: Math.max(longest, stats.streak),
    weeks,
    kept: weeks ? kept : null,
    planned: weeks ? weeks * target : null,
    perWeek: weeks ? done / weeks : null,
  };
}

/* ------------------------------------------------------------------ */
/* Outcomes                                                            */
/* ------------------------------------------------------------------ */

/**
 * How the exercises done since `fromKey` ended: a step up, a hold or a miss.
 * An exercise left out of a workout is not counted, and neither is the first
 * session of an exercise, which only finds its starting weight.
 */
export function outcomeMix(doc, fromKey = null) {
  const mix = { progress: 0, hold: 0, miss: 0, total: 0 };
  const seen = new Set();
  for (const session of doc.sessions) {
    const inRange = !fromKey || localDateKey(session.startedAt) >= fromKey;
    for (const entry of session.entries) {
      if (!entry.sets.length || entry.outcome === 'skipped') continue;
      const first = !seen.has(entry.exerciseId);
      seen.add(entry.exerciseId);
      if (first || !inRange) continue;
      const kind = entry.outcome === 'progress' || entry.outcome === 'top' ? 'progress' : entry.outcome === 'miss' ? 'miss' : 'hold';
      mix[kind] += 1;
      mix.total += 1;
    }
  }
  return mix;
}

/* ------------------------------------------------------------------ */
/* Highlights                                                          */
/* ------------------------------------------------------------------ */

/**
 * The few things most worth knowing right now, as plain facts from the log.
 * Each is { kind, ... }, and the screen puts it into words:
 *   up      the lift that has gained most over the last four weeks. Lifts with weight on them
 *           are measured by estimated 1RM and come first; a bodyweight exercise, measured in
 *           reps, is named only when no weighted lift has moved. A move of under 1% is no move.
 *   held    of the weighted lifts trained in the last four weeks, the one that has stayed
 *           longest at the weight it is at now without a step up (three sessions or more),
 *           and what stands in its way: a rep goal to reach ('reps'), a next weight too far
 *           off ('step'), or nothing heavier to load ('max'). The lift named as up is not
 *           named here as well.
 *   records how many records were set in the last thirty days
 *   habit   sessions done against sessions planned over the whole weeks behind us (four at most)
 */
export function highlights(doc, todayKey, records = []) {
  const out = [];
  if (!doc.sessions.length) return out;
  const lifts = liftsOverview(doc, rangeFrom('4w', todayKey));

  const moved = (lift) => lift.sessionsInRange >= 2 && lift.change > 0 && lift.changePct != null && Math.round(lift.changePct * 100) >= 1;
  const most = (list) => list.reduce((a, b) => (b.changePct > a.changePct ? b : a));
  const weighted = lifts.filter((lift) => !lift.bodyweight && moved(lift));
  const unweighted = lifts.filter((lift) => lift.bodyweight && moved(lift));
  const top = weighted.length ? most(weighted) : unweighted.length ? most(unweighted) : null;
  if (top) {
    out.push({ kind: 'up', exerciseId: top.exerciseId, bodyweight: top.bodyweight, from: top.base[top.measure], to: top.latest[top.measure], changePct: top.changePct });
  }

  const stuck = lifts.filter((lift) => lift.status === 'held' && lift.heldAt >= 3 && lift.sessionsInRange >= 1 && lift !== top);
  if (stuck.length) {
    const longest = stuck.reduce((a, b) => (b.heldAt > a.heldAt ? b : a));
    const { latest } = longest;
    out.push({
      kind: 'held', exerciseId: longest.exerciseId, sessions: longest.heldAt, weight: latest.top,
      // The engine never steps up on reps alone in the last two cases, so the screen must not promise it.
      way: latest.atMax ? 'max' : latest.stepTooLarge ? 'step' : 'reps',
      repGoal: latest.outcome === 'hold' && !latest.atMax && !latest.stepTooLarge ? latest.repGoal : null,
    });
  }

  const since = E.addDays(todayKey, -29);
  const recent = records.filter((r) => localDateKey(r.at) >= since).length;
  if (recent > 0) out.push({ kind: 'records', count: recent });

  const { weeks, kept } = wholeWeeks(doc, todayKey, 4);
  if (weeks > 0) out.push({ kind: 'habit', kept, planned: weeks * weeklyTarget(doc), weeks });
  return out;
}
