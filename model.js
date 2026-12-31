/**
 * The stored document: defaults, validation and schema migrations.
 * No DOM and no storage, so it can be tested on its own.
 */

import { DEFAULT_TINT, DEFAULT_ICON, isTint, isIcon } from './themes.js';
import { DEFAULT_PROFILE, isProfile } from './program.js';
import { EXERCISES, isExercise } from './exercises.js';

export const SCHEMA_VERSION = 1;

export const STANDARD_PLATES = [2.5, 5, 10, 15, 25, 35, 45];
export const HORN_PLATE_SIZES = [2.5, 5];

/**
 * Dumbbell sets that can be filled in with one tap. Weights are per dumbbell,
 * in pounds, as the maker lists them. The first is what a new set-up starts with.
 */
export const DUMBBELL_PRESETS = [
  {
    id: 'selecttech-552',
    name: 'Bowflex SelectTech 552',
    // 2.5 lb steps up to 25 lb, 5 lb steps from there, and one last 2.5 lb step: fifteen settings.
    weights: [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5],
  },
];

/** The preset a list of dumbbell weights matches exactly, or null. */
export function dumbbellPreset(list) {
  if (!Array.isArray(list)) return null;
  const sorted = [...list].sort((a, b) => a - b);
  return DUMBBELL_PRESETS.find((preset) => preset.weights.length === sorted.length && preset.weights.every((w, i) => w === sorted[i])) || null;
}

/**
 * The owner's own programs. A program is kept only whole: a name, one to
 * seven days, and at least one exercise in every day. Its id is "my" and a
 * number, and the id of each of its days is that and another number, so no
 * day of one program is ever taken for a day of another, built-in or not.
 */
export const PROGRAM_LIMITS = { programs: 12, days: 7, slots: 14, name: 40, dayName: 24, sets: [1, 8], reps: [1, 60], rest: [15, 600] };

const PROGRAM_ID = /^my[1-9]\d{0,5}$/;
const DAY_ID = /^my[1-9]\d{0,5}-[1-9]\d{0,5}$/;

export const isProgramId = (id) => typeof id === 'string' && PROGRAM_ID.test(id);

const whole = (value, [lo, hi], fallback) => (Number.isInteger(value) && value >= lo && value <= hi ? value : fallback);
const words = (value, most) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : '');

/** One place in a day, made safe: an exercise the app knows, with sets, a rep range and a rest it can work with. Null for anything else. */
export function cleanSlot(value) {
  if (!value || typeof value !== 'object' || !isExercise(value.exercise)) return null;
  const [sets, lo, hi, rest] = EXERCISES[value.exercise].plan;
  const slot = {
    exercise: value.exercise,
    sets: whole(value.sets, PROGRAM_LIMITS.sets, sets),
    lo: whole(value.lo, PROGRAM_LIMITS.reps, lo),
    hi: whole(value.hi, PROGRAM_LIMITS.reps, hi),
    rest: whole(value.rest, PROGRAM_LIMITS.rest, rest),
    alternate: isExercise(value.alternate) && value.alternate !== value.exercise ? value.alternate : null,
  };
  // The engine reads the range as "from lo to hi": one that does not rise is put back to the exercise's own.
  if (!(slot.lo < slot.hi)) { slot.lo = lo; slot.hi = hi; }
  return slot;
}

/**
 * The places of one day, made safe. A day holds a lift once, because a lift
 * has one record of its weights: a second place for it is left out, and an
 * alternate that is already in the day (as a lift, or as the alternate of an
 * earlier place) is dropped, since swapping it in would put it there twice.
 */
export function cleanSlots(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    if (out.length >= PROGRAM_LIMITS.slots) break;
    const slot = cleanSlot(item);
    if (!slot || out.some((kept) => kept.exercise === slot.exercise)) continue;
    out.push(slot);
  }
  const taken = new Set(out.map((slot) => slot.exercise));
  for (const slot of out) {
    if (!slot.alternate) continue;
    if (taken.has(slot.alternate)) slot.alternate = null; else taken.add(slot.alternate);
  }
  return out;
}

/** The stored programs, with anything that is not a whole program left out. */
export function cleanPrograms(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const dayIds = new Set();
  for (const item of value) {
    if (out.length >= PROGRAM_LIMITS.programs) break;
    if (!item || typeof item !== 'object' || !isProgramId(item.id) || out.some((p) => p.id === item.id)) continue;
    const name = words(item.name, PROGRAM_LIMITS.name);
    if (!name || !Array.isArray(item.days)) continue;
    const days = [];
    for (const day of item.days) {
      if (days.length >= PROGRAM_LIMITS.days) break;
      if (!day || typeof day !== 'object' || typeof day.id !== 'string' || !DAY_ID.test(day.id)) continue;
      if (!day.id.startsWith(`${item.id}-`) || dayIds.has(day.id)) continue;
      const slots = cleanSlots(day.slots);
      if (!slots.length) continue;
      dayIds.add(day.id);
      days.push({ id: day.id, name: words(day.name, PROGRAM_LIMITS.dayName) || `Day ${days.length + 1}`, slots });
    }
    if (!days.length) continue;
    out.push({ id: item.id, name, days });
  }
  return out;
}

/**
 * A program that is being put together, as it stands: it may have no name
 * yet, and days with nothing in them. Null for anything that is not one.
 */
export function cleanDraft(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.days)) return null;
  const id = isProgramId(value.id) ? value.id : null;
  // A day keeps its id only if it is a day of the program being changed, and only the first to claim it:
  // saved, two days with one id would be taken for each other by everything that looks a day up.
  const claimed = new Set();
  const days = value.days
    .filter((day) => day && typeof day === 'object')
    .slice(0, PROGRAM_LIMITS.days)
    .map((day) => {
      const own = id !== null && typeof day.id === 'string' && DAY_ID.test(day.id) && day.id.startsWith(`${id}-`) && !claimed.has(day.id);
      if (own) claimed.add(day.id);
      return { id: own ? day.id : null, name: words(day.name, PROGRAM_LIMITS.dayName), slots: cleanSlots(day.slots) };
    });
  if (!days.length) days.push({ id: null, name: '', slots: [] });
  return {
    id,
    name: typeof value.name === 'string' ? value.name.slice(0, PROGRAM_LIMITS.name) : '',
    days,
    day: whole(value.day, [0, days.length - 1], 0),
  };
}

export function defaultSettings() {
  return {
    units: 'lb',
    barWeight: 45,
    smithBarWeight: 48,
    platePairs: { 45: 1, 25: 1, 15: 1, 10: 1, 5: 1 },
    dumbbells: [...DUMBBELL_PRESETS[0].weights],
    cable: { step: 10, max: 220, hornPlates: [5] },
    increments: { standard: 5, heavyLower: 10, heavyLowerFrom: 150 },
    trainingDays: [1, 2, 4, 5],
    easeIn: true,
    timerSound: true,
    appearance: { tint: DEFAULT_TINT, icon: DEFAULT_ICON },
    // Which program the phone follows: 'overall', 'focus', or the id of one of the owner's own.
    profile: DEFAULT_PROFILE,
  };
}

export function defaultDoc() {
  return {
    schemaVersion: SCHEMA_VERSION,
    setupComplete: false,
    settings: defaultSettings(),
    slotOverrides: {},
    // The owner's own programs, and the one being put together, if any.
    programs: [],
    draft: null,
    exercises: {},
    rotationIndex: 0,
    sessions: [],
    activeSession: null,
    lastBackupAt: null,
  };
}

/**
 * Migrations, keyed by the version they upgrade from. Each takes a document
 * at version N and returns it at version N + 1.
 *   1: (doc) => { ...; doc.schemaVersion = 2; return doc; },
 */
const MIGRATIONS = {};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** Fill in anything a document of the current version may be missing. */
function normalise(doc) {
  const base = defaultDoc();
  const d = { ...base, ...doc };
  const s = isObject(doc.settings) ? doc.settings : {};
  d.settings = {
    ...base.settings,
    ...s,
    cable: { ...base.settings.cable, ...(isObject(s.cable) ? s.cable : {}) },
    increments: { ...base.settings.increments, ...(isObject(s.increments) ? s.increments : {}) },
  };
  // A document from before there was anything to choose has no dumbbell list of its own to lose:
  // only a missing list takes the default, never an empty one.
  if (!Array.isArray(s.dumbbells) && isObject(doc.settings)) d.settings.dumbbells = [];
  // A theme or an icon this version does not know (from a newer one, say) falls back to the usual.
  const look = isObject(s.appearance) ? s.appearance : {};
  d.settings.appearance = {
    tint: isTint(look.tint) ? look.tint : DEFAULT_TINT,
    icon: isIcon(look.icon) ? look.icon : DEFAULT_ICON,
  };
  // A log from before there was a choice was made on the one program there was, and one that
  // names a program this version does not have (from a newer one, say) follows it too.
  d.programs = cleanPrograms(doc.programs);
  d.draft = cleanDraft(doc.draft);
  // A draft of a program that is no longer there has nothing to be saved over: it becomes a new one.
  if (d.draft && d.draft.id && !d.programs.some((p) => p.id === d.draft.id)) {
    d.draft.id = null;
    for (const day of d.draft.days) day.id = null;
  }
  const followable = isProfile(s.profile) || d.programs.some((p) => p.id === s.profile);
  d.settings.profile = followable ? s.profile : DEFAULT_PROFILE;
  d.setupComplete = doc.setupComplete === undefined ? true : Boolean(doc.setupComplete);
  return d;
}

/** Throws an Error with a message fit to show the owner when the document is unusable. */
export function validateDoc(doc) {
  const fail = (why) => { throw new Error(`This backup cannot be used: ${why}.`); };
  if (!isObject(doc)) fail('it is not a workout backup');
  if (doc.schemaVersion !== SCHEMA_VERSION) fail('its version is not supported');
  const s = doc.settings;
  if (!isObject(s)) fail('the settings are missing');
  if (!(isNumber(s.barWeight) && s.barWeight > 0)) fail('the barbell weight is not valid');
  if (!(isNumber(s.smithBarWeight) && s.smithBarWeight > 0)) fail('the Smith bar weight is not valid');
  if (!isObject(s.platePairs)) fail('the plate list is missing');
  if (!Array.isArray(s.dumbbells) || !s.dumbbells.every(isNumber)) fail('the dumbbell list is not valid');
  if (!isObject(s.cable) || !(isNumber(s.cable.step) && s.cable.step > 0) || !(isNumber(s.cable.max) && s.cable.max >= s.cable.step)) fail('the cable stack settings are not valid');
  if (!Array.isArray(s.cable.hornPlates)) fail('the horn plate list is not valid');
  if (!Array.isArray(s.trainingDays) || !s.trainingDays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) fail('the training days are not valid');
  if (!isObject(doc.exercises)) fail('the exercise records are missing');
  if (!isObject(doc.slotOverrides)) fail('the exercise swaps are missing');
  if (!Array.isArray(doc.programs)) fail('the list of programs is not valid');
  if (!Number.isInteger(doc.rotationIndex) || doc.rotationIndex < 0) fail('the rotation position is not valid');
  if (!Array.isArray(doc.sessions)) fail('the workout log is missing');
  for (const session of doc.sessions) {
    if (!isObject(session) || typeof session.dayId !== 'string' || typeof session.startedAt !== 'string' || !Array.isArray(session.entries)) fail('a workout in the log is damaged');
    for (const entry of session.entries) {
      if (!isObject(entry) || typeof entry.exerciseId !== 'string' || !isObject(entry.prescribed) || !Array.isArray(entry.sets)) fail('an exercise in the log is damaged');
      if (!entry.sets.every((set) => isObject(set) && isNumber(set.weight) && isNumber(set.reps))) fail('a set in the log is damaged');
    }
  }
  if (doc.activeSession !== null && !isObject(doc.activeSession)) fail('the workout in progress is damaged');
  return doc;
}

/**
 * Bring any stored or imported document up to the current schema, then check it.
 * Throws when the document is from a newer app version or is not a backup.
 */
export function migrate(input) {
  if (!isObject(input) || !Number.isInteger(input.schemaVersion) || input.schemaVersion < 1) {
    throw new Error('This file is not a workout backup.');
  }
  if (input.schemaVersion > SCHEMA_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Update the app, then import it again.');
  }
  let doc = input;
  while (doc.schemaVersion < SCHEMA_VERSION) {
    const step = MIGRATIONS[doc.schemaVersion];
    if (!step) throw new Error('This backup is from a version that can no longer be read.');
    doc = step(doc);
  }
  return validateDoc(normalise(doc));
}

/** True when the document can be loaded as it stands. */
export function isUsable(doc) {
  try { migrate(doc); return true; } catch { return false; }
}

export function backupFileName(dateKey) {
  return `workout-backup-${dateKey}.json`;
}
