/**
 * Writes CUES.md: every exercise's setup and technique cues, as the app shows
 * them, laid out for the owner to read and correct.
 *
 *   npm run cues
 *
 * The cues themselves live in program.js. After changing one there, run this
 * again; tests/program.test.js fails while the two disagree.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES, LOAD_LABEL, PROFILES, PROGRAMS } from '../program.js';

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
    'To change a cue, edit `program.js`, then run `npm run cues` to rewrite this file.',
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
  return `${out.join('\n').trimEnd()}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, cuesMarkdown());
  console.log(`Wrote CUES.md: ${Object.keys(EXERCISES).length} exercises.`);
}
