/**
 * Writes LIBRARY.md: every exercise in the library, by muscle group, with
 * what it is loaded with, what a program starts it at, why it is here, and
 * where that comes from, with links.
 *
 *   npm run library
 *
 * The exercises live in exercises.js and the links in tools/sources.mjs.
 * After changing either, run this again; tests/exercises.test.js fails while
 * the file and the app disagree.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES, GROUPS, LOAD_LABEL, SOURCES, exercisesIn } from '../exercises.js';
import { ALL_DAYS } from '../program.js';
import { LINKS } from './sources.mjs';

const OUT = fileURLToPath(new URL('../LIBRARY.md', import.meta.url));
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function libraryMarkdown() {
  const all = Object.values(EXERCISES);
  const builtIn = new Set(ALL_DAYS.flatMap((day) => day.slots).flatMap((slot) => [slot.exercise, slot.alternate]).filter(Boolean));
  const uncited = all.filter((ex) => ex.src.length === 0);
  const out = [
    '# The exercise library',
    '',
    `The ${all.length} exercises the app knows, by muscle group. ${builtIn.size} of them are in the two built-in programs or are their alternates; the rest are there for a program you build yourself.`,
    'Every one can be done on the rack, cable stack, bench, bars and dumbbells the app is set up for, can be loaded and progressed by the same rules, and has a drawing of how it moves.',
    '',
    'Each says why it is here: what a published study found, in a sentence, with the study named. The sentences are summaries written for this app, not quotations, and several of the studies measure muscle activity in one session, which is evidence of what an exercise works, not proof of what it builds.',
    `Where no study has measured an exercise, the entry says so. That is the case for ${uncited.length} of them: ${uncited.map((ex) => ex.name).join(', ')}.`,
    '',
    'Nothing here has been checked by a coach or a clinician, and none of it is medical advice. The technique cues for every exercise are in `CUES.md`.',
    '',
    'To change an entry, edit `exercises.js` (and `tools/sources.mjs` for a link), then run `npm run library` to rewrite this file.',
    '',
  ];
  for (const group of GROUPS) {
    out.push(`## ${group}`, '');
    for (const id of exercisesIn(group)) {
      const ex = EXERCISES[id];
      const [sets, lo, hi, rest] = ex.plan;
      out.push(`### ${ex.name}`, '');
      out.push(`${LOAD_LABEL[ex.load]}. Starts at ${sets} sets of ${lo} to ${hi} reps${ex.perSide ? ' per side' : ''}, ${clock(rest)} rest.${builtIn.has(id) ? '' : ' For your own programs.'}`, '');
      out.push(ex.why, '');
      if (ex.src.length) out.push(`Source: ${ex.src.map((key) => `[${SOURCES[key]}](${LINKS[key]})`).join('; ')}.`, '');
    }
  }
  out.push('## Sources', '');
  for (const key of Object.keys(SOURCES).sort()) out.push(`- [${SOURCES[key]}](${LINKS[key]})`);
  return `${out.join('\n').trimEnd()}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, libraryMarkdown());
  console.log(`Wrote LIBRARY.md: ${Object.keys(EXERCISES).length} exercises, ${Object.keys(SOURCES).length} sources.`);
}
