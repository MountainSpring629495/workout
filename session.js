/**
 * Everything that reads or changes the stored document: planning a day,
 * running a workout, finishing it, and the figures the screens show.
 * No DOM and no storage. Times are passed in.
 */

import * as E from './engine.js';
import { EXERCISES, PROFILES, PROGRAMS, WEEKLY_TARGET, dayById, isProfile, programFor } from './program.js';
import { localDateKey } from './format.js';

export const slotKey = (dayId, slotIndex) => `${dayId}:${slotIndex}`;

const isBodyweight = (exerciseId) => EXERCISES[exerciseId]?.load === 'bodyweight';

/** An exercise can be used when something can be loaded for it. */
export function isAvailable(doc, exerciseId) {
  const ex = EXERCISES[exerciseId];
  if (!ex) return false;
  return ex.load === 'bodyweight' || E.loadableWeights(ex.load, doc.settings).length > 0;
}

/** The exercise in a slot: its alternate when the owner has swapped to it. */
export function exerciseForSlot(doc, day, slotIndex) {
  const slot = day.slots[slotIndex];
  const override = doc.slotOverrides?.[slotKey(day.id, slotIndex)];
  return override && override === slot.alternate && isAvailable(doc, override) ? override : slot.exercise;
}

/** The days of the program this phone follows, in the order they come round. */
export function daysOf(doc) {
  return programFor(doc.settings).days;
}

/** Whether a day belongs to the program this phone follows. */
export function inProgram(doc, dayId) {
  return daysOf(doc).some((day) => day.id === dayId);
}

/** The next workout is always the next in the rotation, whatever the weekday. */
export function nextDay(doc) {
  const days = daysOf(doc);
  return days[doc.rotationIndex % days.length];
}

/**
 * Follow another program. The log, the weights and the swaps are kept, and the
 * new program starts at its first day. Not during a workout: returns false then,
 * and for a program this version does not have.
 */
export function setProfile(doc, profile) {
  if (!isProfile(profile) || doc.activeSession) return false;
  if (doc.settings.profile !== profile) {
    doc.settings.profile = profile;
    doc.rotationIndex = 0;
  }
  return true;
}

export function completionsOf(doc, dayId) {
  return doc.sessions.filter((s) => s.dayId === dayId).length;
}

/** The most recent logged entry for an exercise, with its session, or null. */
export function lastEntryFor(doc, exerciseId) {
  for (let i = doc.sessions.length - 1; i >= 0; i--) {
    const entry = doc.sessions[i].entries.find((e) => e.exerciseId === exerciseId && e.sets.length);
    if (entry) return { entry, session: doc.sessions[i] };
  }
  return null;
}

/** What one slot of a day looks like right now: exercise, sets, target, warm-ups. */
export function planSlot(doc, day, slotIndex) {
  const slot = day.slots[slotIndex];
  const exerciseId = exerciseForSlot(doc, day, slotIndex);
  const exercise = EXERCISES[exerciseId];
  const sets = E.setsForToday(slot.sets, completionsOf(doc, day.id), doc.settings.easeIn);
  const prescribed = { sets, lo: slot.lo, hi: slot.hi, rest: slot.rest };
  const record = doc.exercises[exerciseId] || null;
  const list = E.loadableWeights(exercise.load, doc.settings);
  const target = exercise.load === 'bodyweight' || record?.target == null
    ? null
    : E.nearestLoadable(list, record.target) ?? record.target;
  const step = target == null ? null : E.nextStep({
    loadType: exercise.load, lowerBody: exercise.lower, lo: slot.lo, hi: slot.hi, weight: target, settings: doc.settings,
  });
  return {
    slotIndex, slot, exerciseId, exercise, prescribed, record, target, step,
    start: list[0] ?? null,
    last: lastEntryFor(doc, exerciseId),
    warmups: slotIndex === 0 ? E.warmupSets({ loadType: exercise.load, target, settings: doc.settings }) : [],
    swapped: exerciseId !== slot.exercise,
    alternate: slot.alternate ? EXERCISES[slot.alternate] : null,
    alternateAvailable: slot.alternate ? isAvailable(doc, slot.alternate) : false,
  };
}

export function planDay(doc, day) {
  return day.slots.map((_, i) => planSlot(doc, day, i));
}

export function dayEstimateMinutes(doc, day) {
  return E.estimateMinutes(planDay(doc, day).map((p) => ({
    sets: p.prescribed.sets, rest: p.prescribed.rest, perSide: p.exercise.perSide, warmups: p.warmups.length,
  })));
}

/**
 * Make a loaded or imported document safe for this version of the program:
 * a workout in progress or a swap that refers to something the program no
 * longer has is dropped, so no screen meets an exercise it cannot draw.
 * The log itself is never changed.
 */
export function repairDoc(doc) {
  const turns = daysOf(doc).length;
  doc.rotationIndex = Number.isInteger(doc.rotationIndex) && doc.rotationIndex >= 0 ? doc.rotationIndex % turns : 0;

  const active = doc.activeSession;
  if (active) {
    // A workout in progress belongs to the program the phone follows, or it cannot be carried on.
    const day = inProgram(doc, active.dayId) ? dayById(active.dayId) : null;
    const isSet = (s) => s && typeof s === 'object' && Number.isFinite(s.weight) && Number.isFinite(s.reps);
    const isEntry = (e) => e && typeof e === 'object'
      && Object.hasOwn(EXERCISES, e.exerciseId) && Number.isInteger(e.slot) && e.slot >= 0 && e.slot < day.slots.length
      && e.prescribed && [e.prescribed.sets, e.prescribed.lo, e.prescribed.hi, e.prescribed.rest].every(Number.isFinite)
      && Array.isArray(e.sets) && e.sets.length > 0 && e.sets.every(isSet)
      && Array.isArray(e.warmups) && e.warmups.every(isSet);
    const usable = Boolean(day)
      && typeof active.id === 'string' && Number.isFinite(Date.parse(active.startedAt))
      && Array.isArray(active.entries) && active.entries.length > 0 && active.entries.every(isEntry);
    if (!usable) {
      doc.activeSession = null;
    } else {
      if (!Number.isInteger(active.open) || active.open < 0 || active.open >= active.entries.length) active.open = 0;
      const rest = active.rest;
      if (!rest || !Number.isFinite(rest.endsAt) || !Number.isFinite(rest.total) || !(rest.total > 0)) active.rest = null;
    }
  }

  for (const key of Object.keys(doc.slotOverrides)) {
    const cut = key.lastIndexOf(':');
    const day = dayById(key.slice(0, cut));
    const slot = day ? day.slots[Number(key.slice(cut + 1))] : null;
    if (!slot || !slot.alternate || doc.slotOverrides[key] !== slot.alternate) delete doc.slotOverrides[key];
  }
  return doc;
}

/* ------------------------------------------------------------------ */
/* A workout in progress                                               */
/* ------------------------------------------------------------------ */

function buildEntry(plan) {
  const sets = E.prefillSets({
    loadType: plan.exercise.load,
    prescribed: plan.prescribed,
    target: plan.target,
    start: plan.start,
    lastSets: plan.last?.entry.sets || [],
  });
  return {
    slot: plan.slotIndex,
    exerciseId: plan.exerciseId,
    prescribed: { ...plan.prescribed },
    warmups: plan.warmups.map((w) => ({ weight: w.weight, reps: w.reps, done: false })),
    sets: sets.map((s) => ({ weight: s.weight, reps: s.reps, doneAt: null })),
  };
}

export function startSession(doc, nowIso) {
  const day = nextDay(doc);
  doc.activeSession = {
    id: nowIso,
    dayId: day.id,
    startedAt: nowIso,
    entries: planDay(doc, day).map(buildEntry),
    open: 0,
    rest: null,
  };
  return doc.activeSession;
}

const entryDone = (entry) => entry.sets.every((s) => s.doneAt);

function nextOpenEntry(active, from) {
  const n = active.entries.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!entryDone(active.entries[i])) return i;
  }
  return -1;
}

/** Tick or untick a working set. Ticking starts the rest timer (rule 14). */
export function toggleSet(doc, entryIndex, setIndex, nowMs) {
  const active = doc.activeSession;
  const entry = active.entries[entryIndex];
  const set = entry.sets[setIndex];
  if (set.doneAt) {
    set.doneAt = null;
    active.rest = null;
    return { done: false, allDone: false };
  }
  set.doneAt = new Date(nowMs).toISOString();
  // Later sets at the same weight rarely beat this one, so their prefill follows it down.
  for (let j = setIndex + 1; j < entry.sets.length; j++) {
    const later = entry.sets[j];
    if (!later.doneAt && later.weight === set.weight && later.reps > set.reps) later.reps = Math.max(1, set.reps);
  }
  const allDone = active.entries.every(entryDone);
  active.rest = allDone ? null : {
    endsAt: nowMs + entry.prescribed.rest * 1000,
    total: entry.prescribed.rest,
    exerciseId: entry.exerciseId,
  };
  if (entryDone(entry)) {
    const next = nextOpenEntry(active, entryIndex);
    if (next !== -1) active.open = next;
  }
  return { done: true, allDone };
}

export function toggleWarmup(doc, entryIndex, warmupIndex) {
  const w = doc.activeSession.entries[entryIndex].warmups[warmupIndex];
  w.done = !w.done;
}

/** Change a set's weight. Sets still to come follow it. */
export function setWeight(doc, entryIndex, setIndex, weight) {
  const entry = doc.activeSession.entries[entryIndex];
  const set = entry.sets[setIndex];
  set.weight = weight;
  if (!set.doneAt) {
    for (let j = setIndex + 1; j < entry.sets.length; j++) {
      if (!entry.sets[j].doneAt) entry.sets[j].weight = weight;
    }
  }
}

export function setReps(doc, entryIndex, setIndex, reps) {
  doc.activeSession.entries[entryIndex].sets[setIndex].reps = Math.max(0, Math.min(999, Math.round(reps)));
}

export function addSet(doc, entryIndex) {
  const entry = doc.activeSession.entries[entryIndex];
  const last = entry.sets[entry.sets.length - 1];
  entry.sets.push({ weight: last.weight, reps: last.reps, doneAt: null });
}

/** Remove the last set when it is an extra one that has not been done. */
export function removeExtraSet(doc, entryIndex) {
  const entry = doc.activeSession.entries[entryIndex];
  const last = entry.sets[entry.sets.length - 1];
  if (entry.sets.length > entry.prescribed.sets && !last.doneAt) entry.sets.pop();
}

export function openEntry(doc, entryIndex) {
  doc.activeSession.open = entryIndex;
}

export function extendRest(doc, seconds) {
  const rest = doc.activeSession?.rest;
  if (!rest) return;
  rest.endsAt += seconds * 1000;
  rest.total += seconds;
}

export function clearRest(doc) {
  if (doc.activeSession) doc.activeSession.rest = null;
}

/** How long the "rest over" cue stays up after the timer ends. */
export const REST_OVER_MS = 10000;

/**
 * The rest timer as the screen shows it, worked out from timestamps:
 * running (with seconds left), over (for a few seconds after the end), or none.
 */
export function restView(active, nowMs) {
  const rest = active?.rest;
  if (!rest) return { phase: 'none', remaining: 0, fraction: 0 };
  const remaining = E.restRemaining(rest.endsAt, nowMs);
  if (remaining > 0) {
    const fraction = Math.max(0, Math.min(1, (rest.endsAt - nowMs) / (rest.total * 1000)));
    return { phase: 'running', remaining, fraction, exerciseId: rest.exerciseId };
  }
  if (nowMs - rest.endsAt < REST_OVER_MS) return { phase: 'over', remaining: 0, fraction: 0, exerciseId: rest.exerciseId };
  return { phase: 'none', remaining: 0, fraction: 0 };
}

/**
 * Swap a slot between its exercise and its alternate. The choice is kept for
 * future sessions. During a workout the entry is rebuilt, unless a set of it
 * has already been done. Returns false when the swap is not possible.
 */
export function swapSlot(doc, dayId, slotIndex) {
  const day = dayById(dayId);
  const slot = day?.slots[slotIndex];
  if (!slot?.alternate) return false;
  const key = slotKey(dayId, slotIndex);
  const usingAlternate = exerciseForSlot(doc, day, slotIndex) === slot.alternate;
  const active = doc.activeSession?.dayId === dayId ? doc.activeSession : null;
  const entryIndex = active ? active.entries.findIndex((e) => e.slot === slotIndex) : -1;
  const started = entryIndex !== -1 && active.entries[entryIndex].sets.some((s) => s.doneAt);
  if (started) return false;
  if (usingAlternate) {
    delete doc.slotOverrides[key];
  } else {
    if (!isAvailable(doc, slot.alternate)) return false;
    doc.slotOverrides[key] = slot.alternate;
  }
  if (entryIndex !== -1) {
    const plan = planSlot(doc, day, slotIndex);
    plan.prescribed = { ...active.entries[entryIndex].prescribed };
    active.entries[entryIndex] = buildEntry(plan);
  }
  return true;
}

export function discardSession(doc) {
  doc.activeSession = null;
}

/**
 * Finish the workout: decide each exercise's outcome (rules 3 to 7), update
 * the progression records, log the session and move the rotation on.
 * Returns the logged session, or null when no set was completed.
 */
export function finishSession(doc, nowIso) {
  const active = doc.activeSession;
  if (!active) return null;
  const results = active.entries.map((entry) => {
    const exercise = EXERCISES[entry.exerciseId];
    const done = entry.sets.filter((s) => s.doneAt).map((s) => ({ weight: s.weight, reps: s.reps, doneAt: s.doneAt }));
    const record = doc.exercises[entry.exerciseId] || { target: null, misses: 0 };
    const result = E.evaluateExercise({
      loadType: exercise.load,
      lowerBody: exercise.lower,
      prescribed: entry.prescribed,
      sets: done,
      record,
      settings: doc.settings,
    });
    return { entry, done, result };
  });

  doc.activeSession = null;
  if (results.every((r) => r.done.length === 0)) return null;

  for (const { entry, result } of results) {
    if (result.outcome !== 'skipped') {
      doc.exercises[entry.exerciseId] = { target: result.nextTarget, misses: result.misses };
    }
  }

  const session = {
    id: active.id,
    dayId: active.dayId,
    startedAt: active.startedAt,
    finishedAt: nowIso,
    entries: results.map(({ entry, done, result }) => ({
      exerciseId: entry.exerciseId,
      prescribed: { sets: entry.prescribed.sets, lo: entry.prescribed.lo, hi: entry.prescribed.hi },
      sets: done,
      outcome: result.outcome,
      nextTarget: result.nextTarget,
      repGoal: result.repGoal,
      deload: result.deload,
      stepTooLarge: result.stepTooLarge,
      atMax: result.atMax,
    })),
  };
  doc.sessions.push(session);
  doc.rotationIndex = (doc.rotationIndex + 1) % daysOf(doc).length;
  return session;
}

/** What the workout screen needs to draw one exercise in progress. */
export function entryView(doc, entry) {
  const exercise = EXERCISES[entry.exerciseId];
  const bodyweight = exercise.load === 'bodyweight';
  const list = E.loadableWeights(exercise.load, doc.settings);
  const current = entry.sets.find((s) => !s.doneAt) || entry.sets[entry.sets.length - 1];
  const weight = bodyweight ? null : current.weight;
  const record = doc.exercises[entry.exerciseId] || null;
  const day = dayById(doc.activeSession.dayId);
  const slot = day.slots[entry.slot];
  return {
    exercise, bodyweight, list, weight, record, slot,
    done: entry.sets.filter((s) => s.doneAt).length,
    complete: entryDone(entry),
    started: entry.sets.some((s) => s.doneAt),
    last: lastEntryFor(doc, entry.exerciseId),
    step: bodyweight ? null : E.nextStep({
      loadType: exercise.load, lowerBody: exercise.lower, lo: entry.prescribed.lo, hi: entry.prescribed.hi, weight, settings: doc.settings,
    }),
    breakdown: bodyweight ? null : E.plateBreakdown(exercise.load, weight, doc.settings),
    alternate: slot.alternate ? EXERCISES[slot.alternate] : null,
    swapped: entry.exerciseId !== slot.exercise,
    alternateAvailable: slot.alternate ? isAvailable(doc, slot.alternate) : false,
  };
}

export function activeProgress(active) {
  let planned = 0;
  let done = 0;
  let exercisesDone = 0;
  for (const entry of active.entries) {
    planned += entry.sets.length;
    done += entry.sets.filter((s) => s.doneAt).length;
    if (entryDone(entry)) exercisesDone++;
  }
  return { planned, done, exercisesDone, exercises: active.entries.length };
}

/* ------------------------------------------------------------------ */
/* Figures for Today, the summary and the dashboard                    */
/* ------------------------------------------------------------------ */

export function weekOverview(doc, nowMs) {
  const todayKey = localDateKey(nowMs);
  const keys = doc.sessions.map((s) => localDateKey(s.startedAt));
  const stats = E.weekStats(keys, todayKey, WEEKLY_TARGET, 12);
  const trainedDays = new Set(keys.filter((k) => E.weekStart(k) === stats.weekStart).map((k) => E.weekdayOf(k)));
  return { ...stats, todayKey, today: E.weekdayOf(todayKey), doneToday: keys.includes(todayKey), trainedDays };
}

/** Every record ever set, oldest first (rule 11). */
export function allRecords(doc) {
  const history = new Map();
  const out = [];
  for (const session of doc.sessions) {
    for (const entry of session.entries) {
      if (!EXERCISES[entry.exerciseId] || !entry.sets.length) continue;
      const past = history.get(entry.exerciseId) || [];
      const found = E.sessionRecords({
        lo: entry.prescribed.lo, bodyweight: isBodyweight(entry.exerciseId), sets: entry.sets, history: past,
      });
      for (const rec of found) {
        out.push({ ...rec, exerciseId: entry.exerciseId, lo: entry.prescribed.lo, sessionId: session.id, at: session.startedAt });
      }
      history.set(entry.exerciseId, past.concat(entry.sets));
    }
  }
  return out;
}

/**
 * A logged session in two figures, for a row of a list: the sets done and the
 * minutes from start to finish. It reads the one session and nothing else, so
 * a list of every workout costs no more than its length.
 */
export function sessionBrief(session) {
  const done = session.entries.reduce((n, e) => n + e.sets.length, 0);
  const span = Date.parse(session.finishedAt) - Date.parse(session.startedAt);
  return { done, minutes: Number.isFinite(span) ? Math.max(1, Math.round(span / 60000)) : 0 };
}

export function sessionSummary(doc, session) {
  const planned = session.entries.reduce((n, e) => n + (e.prescribed.sets || 0), 0);
  const { done, minutes } = sessionBrief(session);
  const volume = E.sessionVolume(session);
  const previous = E.previousSameDay(doc.sessions, session);
  const previousVolume = previous ? E.sessionVolume(previous) : null;
  return {
    planned, done, minutes, volume, previous, previousVolume,
    change: previous && previousVolume > 0 ? (volume - previousVolume) / previousVolume : null,
    records: allRecords(doc).filter((r) => r.sessionId === session.id),
  };
}

/** One point per session for the lift trend chart. */
export function trendSeries(doc, exerciseId, metric = 'e1rm') {
  const bodyweight = isBodyweight(exerciseId);
  const out = [];
  for (const session of doc.sessions) {
    const entry = session.entries.find((e) => e.exerciseId === exerciseId && e.sets.length);
    if (!entry) continue;
    let value;
    if (bodyweight) value = Math.max(...entry.sets.map((s) => s.reps));
    else if (metric === 'top') value = Math.max(...entry.sets.map((s) => s.weight));
    else value = E.bestEstimate1RM(entry.sets);
    out.push({ at: session.startedAt, value, sets: entry.sets });
  }
  return out;
}

/**
 * Exercises that have at least one logged set, in program order: the program the
 * phone follows first, then anything logged under another one.
 */
export function loggedExercises(doc) {
  const seen = new Set();
  for (const session of doc.sessions) {
    for (const entry of session.entries) if (entry.sets.length) seen.add(entry.exerciseId);
  }
  const ordered = [];
  const others = PROFILES.map((id) => PROGRAMS[id].days).filter((days) => days !== daysOf(doc)).flat();
  for (const day of [...daysOf(doc), ...others]) {
    for (const slot of day.slots) {
      for (const id of [slot.exercise, slot.alternate]) {
        if (id && seen.has(id) && !ordered.includes(id)) ordered.push(id);
      }
    }
  }
  return ordered;
}

/** Working sets done this week and planned per week, by primary muscle group. */
export function weeklyGroupSets(doc, weekStartKey) {
  const sessions = doc.sessions.map((s) => ({ dateKey: localDateKey(s.startedAt), entries: s.entries }));
  const done = E.weeklySetsByGroup(sessions, weekStartKey, (id) => EXERCISES[id]?.group);
  const planned = {};
  for (const day of daysOf(doc)) {
    for (const slot of day.slots) {
      const group = EXERCISES[slot.exercise].group;
      planned[group] = (planned[group] || 0) + slot.sets;
    }
  }
  return { done, planned };
}

/* ------------------------------------------------------------------ */
/* Backups                                                             */
/* ------------------------------------------------------------------ */

export function sessionsSinceBackup(doc) {
  if (!doc.lastBackupAt) return doc.sessions.length;
  const since = Date.parse(doc.lastBackupAt);
  return doc.sessions.filter((s) => Date.parse(s.finishedAt || s.startedAt) > since).length;
}

/** Prompt for a backup after every fourth workout that has not been backed up. */
export function backupDue(doc) {
  const n = sessionsSinceBackup(doc);
  return n > 0 && n % 4 === 0;
}
