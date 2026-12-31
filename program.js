/**
 * The programs. Pure data. The technique cues are drafts for the owner to review.
 *
 * Overall is the program of the brief (section 8): four days on an upper and
 * lower split. Focus puts the glutes first, on the same rack and under the
 * same rules: three days built around hip thrusts, hinges and single-leg
 * work, and one for shoulders and back. A phone follows one of them, chosen
 * at set-up (settings.profile) and changeable in Settings. The exercises are
 * one list, so a lift that is in both keeps one record of its weights.
 *
 * load: barbell | smith | landmine | cable | dumbbell | bodyweight
 * lower: a lower-body lift (affects the minimum increase for barbell and Smith lifts)
 * perSide: reps are done on each side and logged once
 */

import { EXERCISES, GROUPS, LOAD_LABEL } from './exercises.js';

export { EXERCISES, GROUPS, LOAD_LABEL };

const slot = (exercise, sets, lo, hi, rest, alternate = null) => ({ exercise, sets, lo, hi, rest, alternate });

const OVERALL_DAYS = [
  {
    id: 'upper-a', name: 'Upper A', focus: 'Chest, back, shoulders, arms',
    slots: [
      slot('bench-press', 3, 8, 12, 150, 'smith-bench-press'),
      slot('seated-cable-row', 3, 8, 12, 120, 'landmine-row'),
      slot('smith-shoulder-press', 3, 8, 12, 120, 'db-shoulder-press'),
      slot('lat-pulldown', 3, 8, 12, 120, 'pull-up'),
      slot('triceps-pushdown', 2, 10, 15, 75),
      slot('cable-curl', 2, 10, 15, 75, 'db-curl'),
    ],
  },
  {
    id: 'lower-a', name: 'Lower A', focus: 'Quads, hamstrings, calves, core',
    slots: [
      slot('back-squat', 3, 8, 12, 150, 'smith-squat'),
      slot('romanian-deadlift', 3, 8, 12, 120, 'db-romanian-deadlift'),
      slot('smith-split-squat', 2, 8, 12, 90, 'db-split-squat'),
      slot('smith-calf-raise', 3, 10, 15, 60),
      slot('hanging-knee-raise', 3, 8, 15, 60),
    ],
  },
  {
    id: 'upper-b', name: 'Upper B', focus: 'Chest, back, shoulders, arms',
    slots: [
      slot('incline-smith-press', 3, 8, 12, 150, 'incline-db-press'),
      slot('landmine-row', 3, 8, 12, 120, 'bent-over-row'),
      slot('lat-pulldown', 3, 8, 12, 120, 'pull-up'),
      slot('cable-lateral-raise', 2, 12, 15, 60, 'db-lateral-raise'),
      slot('face-pull', 2, 12, 15, 60),
      slot('overhead-triceps-extension', 2, 10, 15, 75),
      slot('rope-hammer-curl', 2, 10, 15, 75, 'db-hammer-curl'),
    ],
  },
  {
    id: 'lower-b', name: 'Lower B', focus: 'Quads, glutes, calves, core',
    slots: [
      slot('smith-squat', 3, 8, 12, 150, 'leg-press'),
      slot('smith-hip-thrust', 3, 8, 12, 120, 'barbell-hip-thrust'),
      slot('cable-pull-through', 3, 10, 15, 90),
      slot('smith-calf-raise', 3, 10, 15, 60),
      slot('cable-crunch', 3, 10, 15, 60),
    ],
  },
];

const FOCUS_DAYS = [
  {
    id: 'glutes-a', name: 'Glutes A', focus: 'Glutes, hamstrings, core',
    slots: [
      slot('smith-hip-thrust', 3, 8, 12, 150, 'barbell-hip-thrust'),
      slot('romanian-deadlift', 3, 8, 12, 120, 'db-romanian-deadlift'),
      slot('smith-split-squat', 2, 8, 12, 90, 'db-split-squat'),
      slot('side-lying-leg-raise', 2, 12, 20, 60),
      slot('hanging-knee-raise', 2, 8, 15, 60),
    ],
  },
  {
    id: 'focus-upper', name: 'Upper', focus: 'Shoulders, back, chest',
    slots: [
      slot('smith-shoulder-press', 3, 8, 12, 150, 'db-shoulder-press'),
      slot('lat-pulldown', 3, 8, 12, 120, 'pull-up'),
      slot('seated-cable-row', 3, 8, 12, 120, 'landmine-row'),
      slot('incline-smith-press', 2, 8, 12, 120, 'incline-db-press'),
      slot('cable-lateral-raise', 3, 12, 15, 60, 'db-lateral-raise'),
      slot('face-pull', 2, 12, 15, 60),
    ],
  },
  {
    id: 'glutes-b', name: 'Glutes B', focus: 'Glutes, quads, core',
    slots: [
      slot('smith-squat', 3, 8, 12, 150, 'leg-press'),
      slot('cable-pull-through', 3, 10, 15, 90),
      slot('smith-reverse-lunge', 2, 8, 12, 90, 'db-reverse-lunge'),
      slot('single-leg-glute-bridge', 2, 10, 15, 60),
      slot('pallof-press', 2, 10, 12, 60),
    ],
  },
  {
    id: 'glutes-c', name: 'Glutes C', focus: 'Glutes, shoulders, back',
    slots: [
      slot('smith-hip-thrust', 3, 8, 12, 150, 'barbell-hip-thrust'),
      slot('cable-pull-through', 2, 10, 15, 90),
      slot('side-lying-leg-raise', 2, 12, 20, 60),
      slot('cable-lateral-raise', 3, 12, 15, 60, 'db-lateral-raise'),
      slot('lat-pulldown', 2, 8, 12, 120, 'pull-up'),
      slot('hanging-knee-raise', 2, 8, 15, 60),
    ],
  },
];

/**
 * The programs a phone can follow. `about` is the line under the name where
 * the choice is made, `eyebrow` the line over the title of the Program tab,
 * and `note` what that tab says about how the week is put together.
 */
export const PROGRAMS = {
  overall: {
    id: 'overall', name: 'Overall',
    about: 'The whole body. Upper and lower days, with every muscle group trained twice a week.',
    eyebrow: 'Four days, upper and lower',
    note: 'Each muscle group is trained twice a week.',
    days: OVERALL_DAYS,
  },
  focus: {
    id: 'focus', name: 'Focus',
    about: 'Glutes first. Three days built around hip thrusts, hinges and single-leg work, and one for shoulders and back.',
    eyebrow: 'Four days, glutes first',
    note: 'Glutes are trained on three days a week, shoulders and back on two.',
    days: FOCUS_DAYS,
  },
};

/** In the order they are offered. */
export const PROFILES = ['overall', 'focus'];
export const DEFAULT_PROFILE = 'overall';

export const isProfile = (id) => typeof id === 'string' && Object.hasOwn(PROGRAMS, id);

/** The program a set of settings follows. Anything unknown follows Overall. */
export function programFor(settings) {
  return PROGRAMS[isProfile(settings?.profile) ? settings.profile : DEFAULT_PROFILE];
}

/** Every day of every program. Day ids are never shared between programs. */
export const ALL_DAYS = PROFILES.flatMap((id) => PROGRAMS[id].days);

/**
 * The program of the brief, by its old names. Only tests and tools may use
 * these: the app follows the phone's own program (programFor), and a test
 * keeps it to that.
 */
export const DAYS = OVERALL_DAYS;
export const ROTATION = DAYS.map((d) => d.id);

export const WEEKLY_TARGET = 4;

/** A day of any program: the log may hold workouts from a program the phone no longer follows. */
export function dayById(id) {
  return ALL_DAYS.find((d) => d.id === id) || null;
}
