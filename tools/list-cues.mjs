/**
 * Writes CUES.md: every exercise's setup and technique cues, as the app shows
 * them, laid out for the owner to read and correct.
 *
 *   npm run cues
 *
 * The cues themselves live in exercises.js. After changing one there, run this
 * again; tests/program.test.js fails while the two disagree.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES, GROUPS, LOAD_LABEL, PROFILES, PROGRAMS } from '../program.js';

const OUT = fileURLToPath(new URL('../CUES.md', import.meta.url));

function exerciseLines(exercise) {
  const lines = [`Setup: ${exercise.setup}`, ''];
  for (const cue of exercise.cues) lines.push(`- ${cue}`);
  if (exercise.harder) lines.push('', `When every set reaches the top of the range, the app suggests: ${exercise.harder}.`);
  return lines;
}

export function cuesMarkdown() {
  const out = [
    '# Technique cues: drafts for review',
    '',
    'These are the setup line and the cues the app shows under "How to do it" for each exercise, and in the Program tab.',
    'They are drafts. Nothing here has been checked by a coach, and none of it is final until the owner has read it.',
    'The same goes for the Focus program itself: its days, sets and reps are a draft on the rules of the brief.',
    '',
    'The two built-in programs come first, day by day. After them is the rest of the exercise library: the exercises that are in neither, for a program you build yourself. Why each exercise is in the library, and the studies behind it, is in `LIBRARY.md`.',
    '',
    'To change a cue, edit `exercises.js`, then run `npm run cues` to rewrite this file.',
    '',
  ];
  const seen = new Map(); // exercise id -> the day it was first written out under

  // An exercise is written out once; where it comes up again, the file points back.
  const body = (id, dayName) => {
    if (seen.has(id)) {
      out.push(`Same exercise and cues as under ${seen.get(id)}.`, '');
      return;
    }
    seen.set(id, dayName);
    out.push(...exerciseLines(EXERCISES[id]), '');
  };

  for (const profile of PROFILES) {
    const program = PROGRAMS[profile];
    out.push(`## ${program.name}`, '', program.about, '');
    for (const day of program.days) {
      const where = `${program.name}, ${day.name}`;
      out.push(`### ${day.name}`, '', `${day.focus}.`, '');
      day.slots.forEach((slot, index) => {
        const exercise = EXERCISES[slot.exercise];
        out.push(`#### ${index + 1}. ${exercise.name}`, '');
        out.push(`${slot.sets} sets of ${slot.lo} to ${slot.hi} reps${exercise.perSide ? ' per side' : ''}, ${slot.rest} seconds rest. ${LOAD_LABEL[exercise.load]}.`, '');
        body(slot.exercise, where);
        if (slot.alternate) {
          out.push(`##### Alternate: ${EXERCISES[slot.alternate].name}`, '');
          body(slot.alternate, where);
        }
      });
    }
  }
  // Everything else in the library, by muscle group: what a program of the owner's own can be built from.
  out.push('## The rest of the library', '', 'Exercises that are in neither program, for a program of your own. Each is shown with the sets and reps it starts at when it is added to a day.', '');
  for (const group of GROUPS) {
    const rest = Object.values(EXERCISES).filter((exercise) => exercise.group === group && !seen.has(exercise.id));
    if (!rest.length) continue;
    out.push(`### ${group}`, '');
    for (const exercise of rest) {
      const [sets, lo, hi, pause] = exercise.plan;
      out.push(`#### ${exercise.name}`, '');
      out.push(`${sets} sets of ${lo} to ${hi} reps${exercise.perSide ? ' per side' : ''}, ${pause} seconds rest. ${LOAD_LABEL[exercise.load]}.`, '');
      out.push(...exerciseLines(exercise), '');
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, cuesMarkdown());
  console.log(`Wrote CUES.md: ${Object.keys(EXERCISES).length} exercises.`);
}
