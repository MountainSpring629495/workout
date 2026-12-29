/**
 * Which program the phone follows: Overall or Focus.
 *
 * It is asked once at set-up, straight after Get Started, and can be changed
 * in Settings. Changing it keeps everything that has been logged: a lift that
 * is in both programs carries its weights across, and the new program starts
 * at its first day.
 */

import { h, icon, confirmSheet, toast } from '../ui.js';
import * as S from '../session.js';
import { PROFILES, PROGRAMS, programFor } from '../program.js';
import { navBar, section, group, row, note } from './parts.js';

const setsOf = (program) => program.days.reduce((n, day) => n + day.slots.reduce((m, slot) => m + slot.sets, 0), 0);

/**
 * The programs as choices, one of them ticked. `onPick` is told which one was
 * tapped; what happens then is for the screen it is on to decide.
 */
export function profileChoices(current, onPick) {
  return h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Program' },
    PROFILES.map((id) => {
      const program = PROGRAMS[id];
      const on = id === current;
      return h('button', {
        class: `choice${on ? ' is-on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), key: `choice-${id}`,
        dataset: { profile: id }, onclick: () => onPick(id),
      },
      h('span', { class: 'choice-mark' }, on ? icon('check', 18) : null),
      h('span', { class: 'choice-text' },
        h('span', { class: 'choice-name' }, program.name),
        h('span', { class: 'choice-about' }, program.about),
        h('span', { class: 'choice-days' }, `${program.days.map((day) => day.name).join(' \u00b7 ')}`),
        h('span', { class: 'choice-sets' }, `${program.days.length} days \u00b7 ${setsOf(program)} sets a week`)));
    }));
}

/** At set-up there is nothing to lose, so a tap is the choice. */
export function profileSetup(app) {
  return profileChoices(app.doc.settings.profile, (id) => app.update((doc) => { S.setProfile(doc, id); }));
}

/** The row in Settings. */
export function profileRow(app) {
  return group(row({
    title: 'Profile', lead: icon('program', 24), value: programFor(app.doc.settings).name,
    action: 'profile', onClick: () => app.go({ name: 'profile' }),
  }));
}

async function choose(app, id) {
  const doc = app.doc;
  if (id === doc.settings.profile) return;
  const program = PROGRAMS[id];
  if (doc.activeSession) { toast('Finish your workout first'); return; }
  // With a log behind it the change is worth a question; on an empty one a tap is enough.
  if (doc.sessions.length) {
    const ok = await confirmSheet({
      title: `Follow ${program.name}?`,
      message: `Your log, your weights and your swaps are kept. Your next workout will be ${program.days[0].name}, the first day of ${program.name}.`,
      confirm: `Follow ${program.name}`,
    });
    if (!ok) return;
  }
  let done = false;
  app.update((d) => { done = S.setProfile(d, id); });
  if (done) toast(`Now following ${program.name}`);
}

export function profileScreen(app) {
  const busy = Boolean(app.doc.activeSession);
  return {
    key: 'profile',
    bar: navBar({ title: 'Profile', onBack: () => app.back(), backLabel: 'Settings' }),
    body: [
      section(null,
        profileChoices(app.doc.settings.profile, (id) => choose(app, id)),
        busy ? note('A workout is in progress. Finish it before you change the program.') : null,
        note('Both programs run on the same equipment and add weight by the same rules. A lift that is in both keeps one record, so nothing starts again.'),
        note('Workouts you have logged stay in Progress whichever program you follow.')),
    ],
  };
}
