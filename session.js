/**
 * Everything that reads or changes the stored document: planning a day,
 * running a workout, finishing it, and the figures the screens show.
 * No DOM and no storage. Times are passed in.
 */

import * as E from './engine.js';
import { EXERCISES, PROFILES, PROGRAMS, DEFAULT_PROFILE, dayById as builtInDay, isProfile } from './program.js';
import { isExercise } from './exercises.js';
import { PROGRAM_LIMITS, cleanSlot, cleanSlots, isProgramId } from './model.js';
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

const GROUP_WORD = {
  Chest: 'chest', Back: 'back', Shoulders: 'shoulders', Arms: 'arms', Quads: 'quads',
  'Hamstrings and glutes': 'glutes and hamstrings', Calves: 'calves', Core: 'core',
};
const COUNT_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

/** What a day trains, in the order it trains it: "Chest, back, arms". */
export function focusOf(slots) {
  const seen = [];
  for (const slot of slots) {
    const word = GROUP_WORD[EXERCISES[slot.exercise]?.group];
    if (word && !seen.includes(word)) seen.push(word);
  }
  const text = seen.slice(0, 4).join(', ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'No exercises yet';
}

const shownPrograms = new WeakMap();

/** One of the owner's programs as the screens read any program: with what each day trains, and the lines said about it. */
function shown(program) {
  let view = shownPrograms.get(program);
  if (!view) {
    const count = program.days.length;
    view = {
      id: program.id,
      name: program.name,
      custom: true,
      about: 'Your own program, put together from the exercise library.',
      eyebrow: `${COUNT_WORD[count] || count} ${count === 1 ? 'day' : 'days'}, your own`,
      note: 'This is your own program.',
      days: program.days.map((day) => ({ ...day, focus: focusOf(day.slots) })),
    };
    shownPrograms.set(program, view);
  }
  return view;
}

/** The owner's own program with this id, as it is stored, or null. */
export function customProgram(doc, id) {
  if (!isProgramId(id) || !Array.isArray(doc.programs)) return null;
  return doc.programs.find((program) => program.id === id) || null;
}

/** The program this phone follows: a built-in one, or one of the owner's own. Anything unknown follows Overall. */
export function programOf(doc) {
  const profile = doc.settings?.profile;
  const own = customProgram(doc, profile);
  if (own) return shown(own);
  return PROGRAMS[isProfile(profile) ? profile : DEFAULT_PROFILE];
}

/** Every program this phone could follow: the built-in ones, then the owner's own. */
export function programsOf(doc) {
  return [...PROFILES.map((id) => PROGRAMS[id]), ...(Array.isArray(doc.programs) ? doc.programs : []).map(shown)];
}

/** The days of the program this phone follows, in the order they come round. */
export function daysOf(doc) {
  return programOf(doc).days;
}

/**
 * A day of any program the phone has, built-in or the owner's own. The log may
 * hold workouts of a day that has since been removed: null for those.
 */
export function dayById(doc, id) {
  const builtIn = builtInDay(id);
  if (builtIn) return builtIn;
  if (typeof id !== 'string' || !Array.isArray(doc.programs)) return null;
  for (const program of doc.programs) {
    const day = shown(program).days.find((d) => d.id === id);
    if (day) return day;
  }
  return null;
}

/** What the day of a workout was called when it was done, whatever has happened to its program since. */
export function dayNameOf(doc, session) {
  return (typeof session.dayName === 'string' && session.dayName) || dayById(doc, session.dayId)?.name || 'Workout';
}

/**
 * How many sessions make a full week: as many as the program has days. For the
 * two built-in programs that is the four of the brief (rule 12).
 */
export function weeklyTarget(doc) {
  return Math.max(1, Math.min(7, daysOf(doc).length));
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
  const known = isProfile(profile) || Boolean(customProgram(doc, profile));
  if (!known || doc.activeSession) return false;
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
  if (!Array.isArray(doc.programs)) doc.programs = [];
  if (doc.draft === undefined) doc.draft = null;
  const turns = daysOf(doc).length;
  doc.rotationIndex = Number.isInteger(doc.rotationIndex) && doc.rotationIndex >= 0 ? doc.rotationIndex % turns : 0;

  const active = doc.activeSession;
  if (active) {
    // A workout in progress belongs to the program the phone follows, or it cannot be carried on.
    const day = inProgram(doc, active.dayId) ? dayById(doc, active.dayId) : null;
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
    const day = dayById(doc, key.slice(0, cut));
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
    // The name goes into the log with the workout: a program of the owner's own can be renamed or removed later.
    dayName: day.name,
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
  const day = dayById(doc, dayId);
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
    dayName: dayNameOf(doc, active),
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
  const day = dayById(doc, doc.activeSession.dayId);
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
  const stats = E.weekStats(keys, todayKey, weeklyTarget(doc), 12);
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
 * phone follows first, then those of the other programs, then any that no
 * program has any longer (its day was changed, or its program removed), which
 * keep their history all the same.
 */
export function loggedExercises(doc) {
  const seen = new Set();
  for (const session of doc.sessions) {
    for (const entry of session.entries) if (entry.sets.length) seen.add(entry.exerciseId);
  }
  const ordered = [];
  const others = programsOf(doc).map((program) => program.days).filter((days) => days !== daysOf(doc)).flat();
  for (const day of [...daysOf(doc), ...others]) {
    for (const slot of day.slots) {
      for (const id of [slot.exercise, slot.alternate]) {
        if (id && seen.has(id) && !ordered.includes(id)) ordered.push(id);
      }
    }
  }
  for (const id of seen) if (isExercise(id) && !ordered.includes(id)) ordered.push(id);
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
/* The owner's own programs                                            */
/* ------------------------------------------------------------------ */

const copySlots = (slots) => cleanSlots(slots);
/** What a copy of a program is called to begin with. */
const copyName = (program) => String(program.custom ? `${program.name} 2` : `My ${program.name}`).replace(/\s+/g, ' ').trim().slice(0, PROGRAM_LIMITS.name);
const tidy = (text, most) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, most);

/**
 * Start putting a program together. The draft is kept in the document, so
 * closing the app loses nothing, and nothing follows it until it is saved.
 *   { editing: id }  one of the owner's programs, to change it
 *   { copyOf: id }   a new program that starts as a copy of another, built-in or not
 *   {}               a new program with one empty day
 * Returns the draft, or null when the program asked for is not there.
 */
export function startDraft(doc, { editing = null, copyOf = null } = {}) {
  if (editing) {
    const program = customProgram(doc, editing);
    if (!program) return null;
    doc.draft = {
      id: program.id,
      name: program.name,
      days: program.days.map((day) => ({ id: day.id, name: day.name, slots: copySlots(day.slots) })),
      day: 0,
    };
    return doc.draft;
  }
  const source = copyOf ? programsOf(doc).find((program) => program.id === copyOf) || null : null;
  if (copyOf && !source) return null;
  doc.draft = {
    id: null,
    name: source ? copyName(source) : '',
    days: source
      ? source.days.map((day) => ({ id: null, name: day.name, slots: copySlots(day.slots) }))
      : [{ id: null, name: '', slots: [] }],
    day: 0,
  };
  return doc.draft;
}

export function discardDraft(doc) {
  doc.draft = null;
}

/**
 * Whether the draft holds anything that would be lost with it: for a new
 * program, a name or an exercise; for one that is being changed, any
 * difference from the program as it is saved.
 */
export function draftChanged(doc) {
  const draft = doc.draft;
  if (!draft) return false;
  const shape = (name, days, withIds) => JSON.stringify([name, days.map((day) => [withIds ? day.id : null, day.name, day.slots.map((slot) => [slot.exercise, slot.sets, slot.lo, slot.hi, slot.rest, slot.alternate])])]);
  const saved = draft.id ? customProgram(doc, draft.id) : null;
  if (saved) return shape(draft.name, draft.days, true) !== shape(saved.name, saved.days, true);
  // A copy that has not been touched since it was made is not work either: it can be made again in a tap.
  const mine = shape(draft.name, draft.days, false);
  if (programsOf(doc).some((program) => mine === shape(copyName(program), program.days.map((day) => ({ name: day.name, slots: copySlots(day.slots) })), false))) return false;
  return Boolean(draft.name.trim()) || draft.days.length > 1 || draft.days.some((day) => day.name.trim() || day.slots.length > 0);
}

/**
 * What each day of a draft is called. One with no name of its own is "Day"
 * and its place in the order, or the next number after that which no other
 * day of the draft is using, so that no two days ever read the same.
 */
export function draftDayNames(draft) {
  const own = draft.days.map((day) => tidy(day.name, PROGRAM_LIMITS.dayName));
  const taken = new Set(own.filter(Boolean));
  return own.map((name, i) => {
    if (name) return name;
    let n = i + 1;
    while (taken.has(`Day ${n}`)) n++;
    taken.add(`Day ${n}`);
    return `Day ${n}`;
  });
}

/** Add a day to the draft and turn to it. False when it has as many as a week holds. */
export function draftAddDay(doc) {
  const draft = doc.draft;
  if (!draft || draft.days.length >= PROGRAM_LIMITS.days) return false;
  draft.days.push({ id: null, name: '', slots: [] });
  draft.day = draft.days.length - 1;
  return true;
}

/** Remove a day from the draft. The last one stays. */
export function draftRemoveDay(doc, index) {
  const draft = doc.draft;
  if (!draft || draft.days.length <= 1 || !draft.days[index]) return false;
  draft.days.splice(index, 1);
  draft.day = Math.max(0, Math.min(draft.days.length - 1, draft.day > index ? draft.day - 1 : draft.day));
  return true;
}

/** Whether a day of the draft already has an exercise. A day holds a lift once: it has one record of its weights. */
export function draftHas(doc, dayIndex, exerciseId) {
  return Boolean(doc.draft?.days[dayIndex]?.slots.some((slot) => slot.exercise === exerciseId));
}

/** Put an exercise at the end of a day of the draft, at the sets and reps it usually starts at. */
export function draftAddSlot(doc, dayIndex, exerciseId) {
  const day = doc.draft?.days[dayIndex];
  if (!day || !isExercise(exerciseId) || day.slots.length >= PROGRAM_LIMITS.slots || draftHas(doc, dayIndex, exerciseId)) return false;
  day.slots.push(cleanSlot({ exercise: exerciseId }));
  // It is in the day in its own right now, so it is no longer another lift's alternate there:
  // swapped in, it would be in the day twice, with one record of its weights between them.
  for (const slot of day.slots) if (slot.alternate === exerciseId) slot.alternate = null;
  return true;
}

export function draftRemoveSlot(doc, dayIndex, exerciseId) {
  const day = doc.draft?.days[dayIndex];
  const at = day ? day.slots.findIndex((slot) => slot.exercise === exerciseId) : -1;
  if (at === -1) return false;
  day.slots.splice(at, 1);
  return true;
}

/** Move an exercise up or down its day. */
export function draftMoveSlot(doc, dayIndex, from, to) {
  const day = doc.draft?.days[dayIndex];
  if (!day || !day.slots[from] || to < 0 || to >= day.slots.length || from === to) return false;
  const [slot] = day.slots.splice(from, 1);
  day.slots.splice(to, 0, slot);
  return true;
}

/** Change the sets, the rep range or the rest of one place in a day. What cannot be worked with is refused. */
export function draftSetSlot(doc, dayIndex, slotIndex, change) {
  const day = doc.draft?.days[dayIndex];
  const slot = day?.slots[slotIndex];
  if (!slot) return false;
  const next = { ...slot, ...change, exercise: slot.exercise, alternate: slot.alternate };
  const within = (value, [lo, hi]) => Number.isInteger(value) && value >= lo && value <= hi;
  if (!within(next.sets, PROGRAM_LIMITS.sets) || !within(next.lo, PROGRAM_LIMITS.reps) || !within(next.hi, PROGRAM_LIMITS.reps)) return false;
  if (!within(next.rest, PROGRAM_LIMITS.rest) || !(next.lo < next.hi)) return false;
  day.slots[slotIndex] = next;
  return true;
}

/**
 * What stands in the way of saving the draft, or null when nothing does:
 *   { why: 'name' }        it has no name
 *   { why: 'empty', day }  that day has no exercises
 *   { why: 'busy' }        it is the program of the workout in progress
 *   { why: 'full' }        the phone has as many programs as it keeps
 */
export function draftProblem(doc) {
  const draft = doc.draft;
  if (!draft) return { why: 'none' };
  if (!tidy(draft.name, PROGRAM_LIMITS.name)) return { why: 'name' };
  const empty = draft.days.findIndex((day) => day.slots.length === 0);
  if (empty !== -1) return { why: 'empty', day: empty };
  const old = draft.id ? customProgram(doc, draft.id) : null;
  if (old && doc.activeSession && doc.settings.profile === old.id) return { why: 'busy' };
  if (!old && doc.programs.length >= PROGRAM_LIMITS.programs) return { why: 'full' };
  return null;
}

/** The largest number an id can carry (model.js reads ids of up to six digits). */
const MOST = 999999;

/**
 * Numbers for new ids that start with `prefix`. Each call gives one the
 * document has not used: not in `ids`, and not in the log, where the workouts
 * of days and programs that are gone still stand under their old ids. It is
 * one more than the highest in use, or, should that be more than an id can
 * carry, the lowest that is free.
 */
function numbering(doc, prefix, ids) {
  const used = new Set();
  for (const id of [...ids, ...doc.sessions.map((session) => session.dayId), doc.activeSession?.dayId]) {
    if (typeof id !== 'string' || !id.startsWith(prefix)) continue;
    const n = Number.parseInt(id.slice(prefix.length), 10);
    if (Number.isInteger(n) && n >= 1 && n <= MOST) used.add(n);
  }
  return () => {
    let next = used.size ? Math.max(...used) + 1 : 1;
    if (next > MOST) { next = 1; while (used.has(next)) next++; }
    used.add(next);
    return next;
  };
}

/**
 * Save the draft as one of the owner's programs: a new one, or in place of the
 * one it was started from. A day that was kept keeps its id, and with it its
 * place in the log; a new day gets an id nothing in the log has used. Returns
 * the saved program, or null when the draft cannot be saved (see draftProblem).
 */
export function saveDraft(doc) {
  if (draftProblem(doc)) return null;
  const draft = doc.draft;
  const old = draft.id ? customProgram(doc, draft.id) : null;
  const id = old ? old.id : `my${numbering(doc, 'my', doc.programs.map((program) => program.id))()}`;
  const nextDay = numbering(doc, `${id}-`, old ? old.days.map((day) => day.id) : []);
  const names = draftDayNames(draft);
  const kept = new Set();
  const days = draft.days.map((day, i) => {
    // A day that was there before keeps its id, and only one day can be that day.
    const keep = Boolean(old) && old.days.some((d) => d.id === day.id) && !kept.has(day.id);
    if (keep) kept.add(day.id);
    return { id: keep ? day.id : `${id}-${nextDay()}`, name: names[i], slots: copySlots(day.slots) };
  });
  const program = { id, name: tidy(draft.name, PROGRAM_LIMITS.name), days };

  const followed = doc.settings.profile === id;
  const upNext = followed && old ? old.days[doc.rotationIndex % old.days.length]?.id : null;
  if (old) doc.programs[doc.programs.indexOf(old)] = program; else doc.programs.push(program);
  if (followed) {
    // The workout that was next stays next, wherever it now is in the order. If it is gone, the place in the order is kept.
    const at = days.findIndex((day) => day.id === upNext);
    doc.rotationIndex = at !== -1 ? at : doc.rotationIndex % days.length;
  }
  // A swap is kept by a day's place in its list, and the list may have changed.
  for (const key of Object.keys(doc.slotOverrides)) if (key.startsWith(`${id}-`)) delete doc.slotOverrides[key];
  doc.draft = null;
  return program;
}

/**
 * Remove one of the owner's programs. The workouts logged under it stay in the
 * log with the names their days had. Not the program the phone follows.
 */
export function deleteProgram(doc, id) {
  const program = customProgram(doc, id);
  if (!program || doc.settings.profile === id) return false;
  doc.programs = doc.programs.filter((p) => p !== program);
  for (const key of Object.keys(doc.slotOverrides)) if (key.startsWith(`${id}-`)) delete doc.slotOverrides[key];
  if (doc.draft && doc.draft.id === id) doc.draft = null;
  return true;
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
