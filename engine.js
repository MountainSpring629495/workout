/**
 * Calculation engine. Pure: no DOM, no storage, no clock (dates are passed in).
 * Rule numbers refer to section 9 of the build brief.
 *
 * Weights are pounds. Internally they are compared as integer hundredths of a
 * pound, so sums of 2.5 lb plates and the rep-goal arithmetic stay exact.
 */

const SCALE = 100;
const c = (w) => Math.round(Number(w) * SCALE);
const u = (n) => n / SCALE;
const asc = (a, b) => a - b;

const isBarLoad = (loadType) => loadType === 'barbell' || loadType === 'smith';

/* ------------------------------------------------------------------ */
/* Rule 1. Loadable weights                                            */
/* ------------------------------------------------------------------ */

/** Owned plates as [size, count] in hundredths, heaviest first. */
function plateList(platePairs, platesPerPair) {
  return Object.entries(platePairs || {})
    .map(([size, pairs]) => [c(size), Math.max(0, Math.floor(Number(pairs) || 0)) * platesPerPair])
    .filter(([size, count]) => size > 0 && count > 0)
    .sort((a, b) => b[0] - a[0]);
}

/** Small plates allowed on the cable horns: one of each listed size. */
function hornList(settings) {
  return [...new Set((settings.cable?.hornPlates || []).map(c))]
    .filter((p) => p > 0)
    .sort((a, b) => b - a)
    .map((p) => [p, 1]);
}

/** Every total that some combination of the plates can make. */
function reachableSums(plates) {
  let sums = new Set([0]);
  for (const [size, count] of plates) {
    const next = new Set(sums);
    for (const s of sums) for (let k = 1; k <= count; k++) next.add(s + size * k);
    sums = next;
  }
  return sums;
}

/** The combination that makes `target` with the fewest plates, or null. */
function fewestPlates(target, plates) {
  if (target < 0 || !Number.isInteger(target)) return null;
  const capacity = new Array(plates.length + 1).fill(0);
  for (let i = plates.length - 1; i >= 0; i--) capacity[i] = capacity[i + 1] + plates[i][0] * plates[i][1];
  let best = null;
  const picked = [];
  const search = (i, remaining) => {
    if (remaining === 0) {
      if (!best || picked.length < best.length) best = picked.slice();
      return;
    }
    if (i >= plates.length || remaining > capacity[i]) return;
    if (best && picked.length + 1 >= best.length) return;
    const [size, count] = plates[i];
    for (let k = Math.min(count, Math.floor(remaining / size)); k >= 0; k--) {
      for (let j = 0; j < k; j++) picked.push(size);
      search(i + 1, remaining - size * k);
      for (let j = 0; j < k; j++) picked.pop();
    }
  };
  search(0, target);
  return best;
}

function computeLoadable(loadType, s) {
  switch (loadType) {
    case 'barbell':
    case 'smith': {
      const bar = c(loadType === 'smith' ? s.smithBarWeight : s.barWeight);
      return [...reachableSums(plateList(s.platePairs, 1))].map((side) => bar + 2 * side).sort(asc).map(u);
    }
    case 'landmine':
      // Single plates on the free end. The logged weight is the plates added.
      return [...reachableSums(plateList(s.platePairs, 2))].sort(asc).map(u);
    case 'cable': {
      const step = c(s.cable?.step);
      const max = c(s.cable?.max);
      if (!(step > 0) || !(max >= step)) return [];
      const horn = reachableSums(hornList(s));
      const out = new Set();
      for (let pin = step; pin <= max; pin += step) for (const extra of horn) out.add(pin + extra);
      return [...out].sort(asc).map(u);
    }
    case 'dumbbell':
      return [...new Set((s.dumbbells || []).map(c))].filter((w) => w > 0).sort(asc).map(u);
    default:
      return [];
  }
}

const memo = new Map();

/** Sorted list of every weight that can be loaded for this kind of lift. */
export function loadableWeights(loadType, settings) {
  if (loadType === 'bodyweight' || !settings) return [];
  const key = JSON.stringify([
    loadType, settings.barWeight, settings.smithBarWeight,
    settings.platePairs, settings.dumbbells, settings.cable,
  ]);
  let list = memo.get(key);
  if (!list) {
    if (memo.size > 60) memo.clear();
    list = Object.freeze(computeLoadable(loadType, settings));
    memo.set(key, list);
  }
  return list;
}

/** Nearest loadable weight. Ties go down. */
export function nearestLoadable(list, w) {
  const t = c(w);
  let best = null;
  let bestGap = Infinity;
  for (const x of list) {
    const gap = Math.abs(c(x) - t);
    if (gap < bestGap) { best = x; bestGap = gap; }
  }
  return best;
}

export function lightestAtOrAbove(list, w) {
  const t = c(w);
  for (const x of list) if (c(x) >= t) return x;
  return null;
}

export function heaviestAtOrBelow(list, w) {
  const t = c(w);
  let best = null;
  for (const x of list) {
    if (c(x) <= t) best = x; else break;
  }
  return best;
}

export function nextAbove(list, w) {
  const t = c(w);
  for (const x of list) if (c(x) > t) return x;
  return null;
}

export function nextBelow(list, w) {
  const t = c(w);
  let best = null;
  for (const x of list) {
    if (c(x) < t) best = x; else break;
  }
  return best;
}

/**
 * How to load a weight, using the fewest plates.
 *   barbell, smith -> { kind: 'bar', bar, perSide: [...] }
 *   landmine       -> { kind: 'landmine', plates: [...] }
 *   cable          -> { kind: 'cable', pin, horn: [...] }
 *   dumbbell       -> { kind: 'dumbbell', each }
 * Returns null when the weight cannot be loaded with the equipment listed.
 */
export function plateBreakdown(loadType, weight, settings) {
  if (weight == null || !settings) return null;
  const w = c(weight);
  if (isBarLoad(loadType)) {
    const bar = c(loadType === 'smith' ? settings.smithBarWeight : settings.barWeight);
    const plates = fewestPlates((w - bar) / 2, plateList(settings.platePairs, 1));
    return plates ? { kind: 'bar', bar: u(bar), perSide: plates.map(u) } : null;
  }
  if (loadType === 'landmine') {
    const plates = fewestPlates(w, plateList(settings.platePairs, 2));
    return plates ? { kind: 'landmine', plates: plates.map(u) } : null;
  }
  if (loadType === 'cable') {
    const step = c(settings.cable?.step);
    const max = c(settings.cable?.max);
    if (!(step > 0) || !(max >= step)) return null;
    const horn = hornList(settings);
    for (let pin = Math.min(Math.floor(w / step), Math.floor(max / step)) * step; pin >= step; pin -= step) {
      const extra = fewestPlates(w - pin, horn);
      if (extra) return { kind: 'cable', pin: u(pin), horn: extra.map(u) };
    }
    return null;
  }
  if (loadType === 'dumbbell') {
    return loadableWeights('dumbbell', settings).some((x) => c(x) === w) ? { kind: 'dumbbell', each: u(w) } : null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Rule 4. Next step and rep goal                                      */
/* ------------------------------------------------------------------ */

/** Minimum increase: 5 lb, or 10 lb for lower-body barbell and Smith lifts at 150 lb or more. */
export function minIncrease(loadType, lowerBody, weight, settings) {
  const inc = settings?.increments || {};
  const standard = inc.standard ?? 5;
  const heavy = inc.heavyLower ?? 10;
  const from = inc.heavyLowerFrom ?? 150;
  return lowerBody && isBarLoad(loadType) && c(weight) >= c(from) ? heavy : standard;
}

/**
 * Rep goal G = max(hi, ceil(W2 * (30 + lo) / W - 30)).
 * The Epley estimate used in both directions: the reps at W that predict
 * `lo` reps at W2. Computed in integers so exact cases stay exact.
 */
export function repGoalFor(W, W2, lo, hi) {
  const w = c(W);
  const w2 = c(W2);
  if (!(w > 0)) return hi;
  return Math.max(hi, Math.ceil((w2 * (30 + lo) - 30 * w) / w));
}

/** The next weight up from `weight` and the reps needed to earn it. */
export function nextStep({ loadType, lowerBody = false, lo, hi, weight, settings }) {
  const list = loadableWeights(loadType, settings);
  const W2 = loadType === 'cable' || loadType === 'dumbbell'
    ? nextAbove(list, weight)
    : lightestAtOrAbove(list, weight + minIncrease(loadType, lowerBody, weight, settings));
  if (W2 == null) return { W2: null, repGoal: hi, atMax: true, stepTooLarge: false };
  const repGoal = repGoalFor(weight, W2, lo, hi);
  return { W2, repGoal, atMax: false, stepTooLarge: repGoal > hi + 6 };
}

/* ------------------------------------------------------------------ */
/* Rules 3, 5, 7. Session result and outcome                           */
/* ------------------------------------------------------------------ */

/**
 * Decide what happens to an exercise once it is finished.
 * `sets` are the completed working sets, in order: [{ weight, reps }].
 * `record` is the exercise's progression record: { target, misses }.
 */
export function evaluateExercise({ loadType, lowerBody = false, prescribed, sets, record, settings }) {
  const { sets: n, lo, hi } = prescribed;
  const prev = { target: record?.target ?? null, misses: record?.misses ?? 0 };
  const done = (sets || []).filter((s) => s && Number.isFinite(s.reps) && s.reps >= 0);
  const flags = { deload: false, atMax: false, stepTooLarge: false, topOfRange: false };

  if (done.length === 0) {
    return { ...flags, outcome: 'skipped', W: null, R: [], repGoal: null, W2: null, nextTarget: prev.target, misses: prev.misses };
  }

  if (loadType === 'bodyweight') {
    const R = done.map((s) => s.reps);
    const top = R.length >= n && R.every((r) => r >= hi);
    return { ...flags, topOfRange: top, outcome: top ? 'top' : 'hold', W: null, R, repGoal: hi, W2: null, nextTarget: null, misses: 0 };
  }

  const W = done.reduce((max, s) => Math.max(max, Number(s.weight) || 0), 0);
  const R = done.filter((s) => c(s.weight) === c(W)).map((s) => s.reps);
  const step = nextStep({ loadType, lowerBody, lo, hi, weight: W, settings });
  const base = { ...flags, W, R, repGoal: step.repGoal, W2: step.W2, atMax: step.atMax, stepTooLarge: step.stepTooLarge };

  if (!step.atMax && !step.stepTooLarge && R.length >= n && R.every((r) => r >= step.repGoal)) {
    return { ...base, outcome: 'progress', nextTarget: step.W2, misses: 0 };
  }

  if (R.some((r) => r < lo)) {
    const misses = prev.misses + 1;
    if (misses >= 2) {
      const list = loadableWeights(loadType, settings);
      const lighter = heaviestAtOrBelow(list, u(Math.floor((c(W) * 9) / 10)));
      return { ...base, outcome: 'miss', deload: true, nextTarget: lighter ?? list[0] ?? W, misses: 0 };
    }
    return { ...base, outcome: 'miss', nextTarget: W, misses };
  }

  return { ...base, outcome: 'hold', nextTarget: W, misses: 0 };
}

/* ------------------------------------------------------------------ */
/* Rule 8. Ease-in                                                     */
/* ------------------------------------------------------------------ */

/** For the first two completions of a day, exercises prescribed 3 sets are done for 2. */
export function setsForToday(baseSets, completionsOfDay, easeIn) {
  return easeIn && completionsOfDay < 2 && baseSets === 3 ? 2 : baseSets;
}

/* ------------------------------------------------------------------ */
/* Rule 9. Warm-up sets                                                */
/* ------------------------------------------------------------------ */

/**
 * Warm-ups for the first exercise of the day.
 * Bar lifts follow rule 9 as written. Lifts with no bar (a dumbbell or cable
 * alternate in the first slot) get the two percentage sets only.
 */
export function warmupSets({ loadType, target, settings }) {
  if (target == null || loadType === 'bodyweight') return [];
  const list = loadableWeights(loadType, settings);
  if (!list.length) return [];
  const t = c(target);
  const out = [];
  const add = (weight, reps) => {
    if (weight == null || c(weight) >= t) return;
    if (out.some((s) => c(s.weight) === c(weight))) return;
    out.push({ weight, reps });
  };
  if (isBarLoad(loadType)) {
    const bar = list[0];
    if (t <= c(bar)) return [];
    add(bar, 10);
    if (t >= c(bar) + c(40)) {
      add(nearestLoadable(list, target * 0.5), 5);
      add(nearestLoadable(list, target * 0.75), 3);
    }
  } else {
    add(nearestLoadable(list, target * 0.5), 10);
    add(nearestLoadable(list, target * 0.75), 3);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Prefill for a new session (rules 2 and 6)                           */
/* ------------------------------------------------------------------ */

/**
 * The sets shown when an exercise starts: weight from the target (or the
 * lightest loadable weight when there is no target yet), reps from the last
 * session at that weight. A heavier weight than last time starts at `lo`.
 */
export function prefillSets({ loadType, prescribed, target, start, lastSets = [] }) {
  const { sets: n, lo, hi } = prescribed;
  const out = [];
  if (loadType === 'bodyweight') {
    for (let i = 0; i < n; i++) {
      const reps = lastSets.length ? lastSets[Math.min(i, lastSets.length - 1)].reps : lo;
      out.push({ weight: 0, reps: Math.max(1, reps) });
    }
    return out;
  }
  const weight = target ?? start ?? 0;
  const atWeight = lastSets.filter((s) => c(s.weight) === c(weight)).map((s) => s.reps);
  const lastTop = lastSets.length ? Math.max(...lastSets.map((s) => s.weight)) : null;
  for (let i = 0; i < n; i++) {
    let reps;
    if (atWeight.length) reps = atWeight[Math.min(i, atWeight.length - 1)];
    else if (lastTop != null && c(weight) > c(lastTop)) reps = lo;
    else reps = hi;
    out.push({ weight, reps: Math.max(1, reps) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Rule 10. Estimated 1RM (Epley)                                      */
/* ------------------------------------------------------------------ */

export function estimate1RM(weight, reps) {
  if (!(weight > 0) || !(reps >= 1)) return 0;
  if (reps === 1) return weight;
  return Math.round(((weight * (30 + reps)) / 30) * 100) / 100;
}

/** The session value is the best set. */
export function bestEstimate1RM(sets) {
  return (sets || []).reduce((best, s) => Math.max(best, estimate1RM(s.weight, s.reps)), 0);
}

/* ------------------------------------------------------------------ */
/* Rule 11. Records                                                    */
/* ------------------------------------------------------------------ */

/**
 * Records set by `sets` against `history` (every completed set of the same
 * exercise from earlier sessions). The first session of an exercise is the
 * baseline and sets no records.
 *   { type: 'e1rm', value, weight, reps }  best estimated 1RM
 *   { type: 'weight', weight, reps }       heaviest weight for at least `lo` reps
 *   { type: 'reps', weight, reps }         most reps at a weight lifted before
 */
export function sessionRecords({ lo, bodyweight = false, sets, history }) {
  const done = (sets || []).filter((s) => s.reps >= 1);
  const past = (history || []).filter((s) => s.reps >= 1);
  if (!done.length || !past.length) return [];
  const out = [];

  if (bodyweight) {
    const best = Math.max(...done.map((s) => s.reps));
    if (best > Math.max(...past.map((s) => s.reps))) out.push({ type: 'reps', weight: null, reps: best });
    return out;
  }

  const nowE = bestEstimate1RM(done);
  if (nowE > bestEstimate1RM(past) + 1e-9) {
    const top = done.find((s) => estimate1RM(s.weight, s.reps) === nowE);
    out.push({ type: 'e1rm', value: nowE, weight: top.weight, reps: top.reps });
  }

  const heaviest = (list) => list.filter((s) => s.reps >= lo).reduce((max, s) => Math.max(max, s.weight), -Infinity);
  const nowW = heaviest(done);
  if (nowW > -Infinity && c(nowW) > c(heaviest(past))) {
    const reps = Math.max(...done.filter((s) => c(s.weight) === c(nowW)).map((s) => s.reps));
    out.push({ type: 'weight', weight: nowW, reps });
  }

  const pastReps = new Map();
  for (const s of past) pastReps.set(c(s.weight), Math.max(pastReps.get(c(s.weight)) ?? 0, s.reps));
  const weights = [...new Set(done.map((s) => c(s.weight)))].sort((a, b) => b - a);
  for (const w of weights) {
    if (!pastReps.has(w)) continue;
    const reps = Math.max(...done.filter((s) => c(s.weight) === w).map((s) => s.reps));
    if (reps > pastReps.get(w)) { out.push({ type: 'reps', weight: u(w), reps }); break; }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Rule 12. Weeks and streaks                                          */
/* Dates are local calendar keys: "YYYY-MM-DD".                        */
/* ------------------------------------------------------------------ */

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

function keyToUTC(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToKey(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key, days) {
  return utcToKey(keyToUTC(key) + days * DAY_MS);
}

/** 0 is Sunday, as in the data model's trainingDays. */
export function weekdayOf(key) {
  return new Date(keyToUTC(key)).getUTCDay();
}

/** Weeks start on Monday. */
export function weekStart(key) {
  return addDays(key, -((weekdayOf(key) + 6) % 7));
}

/**
 * Sessions this week, the streak, and the last `weeksBack` weeks.
 * The streak counts consecutive weeks that met the target. The current week
 * counts once it has met it, and does not break the streak before then.
 */
export function weekStats(dateKeys, todayKey, target = 4, weeksBack = 12) {
  const counts = new Map();
  for (const key of dateKeys) {
    const start = weekStart(key);
    counts.set(start, (counts.get(start) || 0) + 1);
  }
  const current = weekStart(todayKey);
  const thisWeek = counts.get(current) || 0;
  let streak = thisWeek >= target ? 1 : 0;
  for (let w = addDays(current, -7); (counts.get(w) || 0) >= target; w = addDays(w, -7)) streak++;
  const weeks = [];
  for (let i = weeksBack - 1; i >= 0; i--) {
    const start = addDays(current, -7 * i);
    weeks.push({ start, count: counts.get(start) || 0 });
  }
  return { thisWeek, target, streak, weeks, weekStart: current };
}

/* ------------------------------------------------------------------ */
/* Rule 13. Volume                                                     */
/* ------------------------------------------------------------------ */

/** Weight x reps over completed sets. */
export function setVolume(sets) {
  return (sets || []).reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
}

export function sessionVolume(session) {
  return session.entries.reduce((sum, e) => sum + setVolume(e.sets), 0);
}

/** The session before `session` on the same day of the program, or null. */
export function previousSameDay(sessions, session) {
  let found = null;
  for (const s of sessions) {
    if (s.id === session.id) break;
    if (s.dayId === session.dayId) found = s;
  }
  return found;
}

/**
 * Working sets per primary muscle group in the week starting `weekStartKey`.
 * `sessions` carry a local `dateKey`; `groupOf` maps an exercise id to its group.
 */
export function weeklySetsByGroup(sessions, weekStartKey, groupOf) {
  const out = {};
  for (const s of sessions) {
    if (weekStart(s.dateKey) !== weekStartKey) continue;
    for (const e of s.entries) {
      const group = groupOf(e.exerciseId);
      if (!group) continue;
      out[group] = (out[group] || 0) + e.sets.length;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Rule 14. Rest timer                                                 */
/* ------------------------------------------------------------------ */

/** Whole seconds left, from timestamps, so it survives the app being backgrounded. */
export function restRemaining(endsAtMs, nowMs) {
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}

/* ------------------------------------------------------------------ */
/* Estimated session length                                            */
/* ------------------------------------------------------------------ */

/** Rough minutes for a day: working time plus rest, set-up and warm-ups, to the nearest 5. */
export function estimateMinutes(items) {
  let seconds = 0;
  for (const it of items) {
    seconds += it.sets * ((it.perSide ? 75 : 45) + it.rest) + 90 + (it.warmups || 0) * 60;
  }
  return Math.max(5, Math.round(seconds / 300) * 5);
}
