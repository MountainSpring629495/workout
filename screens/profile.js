/**
 * Which program the phone follows: Overall, Focus, or one the owner has built.
 *
 * It is asked once at set-up, straight after Get Started, and can be changed
 * in Settings and from the Program tab. Changing it keeps everything that has
 * been logged: a lift that is in both programs carries its weights across,
 * and the new program starts at its first day.
 *
 * A program of the owner's own is put together in the builder (builder.js)
 * from the exercise library. From here it can be started, carried on with,
 * changed or followed.
 */

import { h, icon, openSheet, confirmSheet, noticeSheet, toast } from '../ui.js';
import { PROGRAM_LIMITS } from '../model.js';
import * as S from '../session.js';
import { navBar, section, group, row, note, banner } from './parts.js';
import { openLibrary } from './library.js';

const setsOf = (program) => program.days.reduce((n, day) => n + day.slots.reduce((m, slot) => m + slot.sets, 0), 0);
const daysText = (n) => (n === 1 ? '1 day' : `${n} days`);
const setsText = (n) => (n === 1 ? '1 set' : `${n} sets`);
const draftName = (draft) => draft.name.trim() || 'Untitled';

/* ---------------------------- building ---------------------------- */

/** Open the builder on a draft: `options` are those of S.startDraft. */
function begin(app, options) {
  let draft = null;
  app.update((doc) => { draft = S.startDraft(doc, options); });
  if (draft) app.go({ name: 'builder' });
}

/** Carry on with the program that is being built. */
export function resumeDraft(app) {
  if (app.doc.draft) app.go({ name: 'builder' });
}

/** A draft that holds work is not thrown away without a question. Resolves true when it is safe to start another. */
async function clearOfDraft(app) {
  const draft = app.doc.draft;
  if (!S.draftChanged(app.doc)) return true;
  return confirmSheet(draft.id
    ? {
      title: 'Discard your changes?',
      message: `The changes you made to \u201c${draftName(draft)}\u201d have not been saved.`,
      confirm: 'Discard Them', cancel: 'Keep Them', destructive: true,
    }
    : {
      title: 'Discard the program you were building?',
      message: `\u201c${draftName(draft)}\u201d has not been saved.`,
      confirm: 'Discard It', cancel: 'Keep It', destructive: true,
    });
}

/** Change one of the owner's programs. */
export async function editProgram(app, id) {
  const draft = app.doc.draft;
  // The same program is already open in the builder: carry on where it was left.
  if (draft && draft.id === id) { resumeDraft(app); return; }
  if (await clearOfDraft(app)) begin(app, { editing: id });
}

/** Start a new program: from nothing, or from a copy of one there is. */
export async function newProgram(app) {
  const draft = app.doc.draft;
  const changed = S.draftChanged(app.doc);
  const choose = () => openSheet((close) => [
    h('h2', { class: 'sheet-title' }, 'New Program'),
    h('p', { class: 'sheet-text' }, 'Start with nothing in it, or with a copy of a program that you can then change.'),
    h('div', { class: 'group sheet-group' },
      row({ title: 'Start Empty', lead: icon('plus', 24), action: 'draft-empty', onClick: () => { close(); begin(app, {}); } }),
      S.programsOf(app.doc).map((program) => row({
        key: `copy-${program.id}`, title: `Copy ${program.name}`, lead: icon('copy', 24), action: `draft-copy-${program.id}`,
        sub: `${daysText(program.days.length)} \u00b7 ${setsText(setsOf(program))} a week`,
        onClick: () => { close(); begin(app, { copyOf: program.id }); },
      }))),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close() }, 'Cancel')),
  ], { label: 'New Program' });

  // The phone keeps so many programs and no more. Said here, before anything is built that could not be saved.
  if (app.doc.programs.length >= PROGRAM_LIMITS.programs) {
    await noticeSheet({
      title: `${PROGRAM_LIMITS.programs} Programs Is the Most`,
      message: 'To build another, first delete one you no longer use: tap Edit on it, then Delete Program at the foot of its screen.',
    });
    return;
  }
  if (!changed) { choose(); return; }
  // Changes to another program are waiting to be saved: they are not dropped without a question,
  // and once the answer is to drop them they are dropped, whatever is chosen next.
  if (draft.id) {
    if (!(await clearOfDraft(app))) return;
    app.update((doc) => { S.discardDraft(doc); });
    choose();
    return;
  }
  // A new program is already under way: the way back to it comes first.
  openSheet((close) => [
    h('h2', { class: 'sheet-title' }, 'Carry On?'),
    h('p', { class: 'sheet-text' }, `You were building \u201c${draftName(draft)}\u201d. It has not been saved.`),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'confirm' }, onclick: () => { close(); resumeDraft(app); } }, 'Carry On with It'),
      h('button', { class: 'btn btn-fill', type: 'button', dataset: { action: 'start-over' }, onclick: () => { close(); choose(); } }, 'Start a New One'),
      h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close() }, 'Cancel')),
  ], { label: 'Carry on with the program you were building?' });
}

/** A program that is being built and has not been saved: the way back to it, and the way to drop it. */
export function draftBanner(app) {
  const draft = app.doc.draft;
  if (!S.draftChanged(app.doc)) return null;
  const count = draft.days.reduce((n, day) => n + day.slots.length, 0);
  return banner({
    key: 'n-draft', tone: 'info', iconName: 'edit',
    title: draft.id ? 'Changes Not Saved' : 'Unfinished Program',
    text: `\u201c${draftName(draft)}\u201d \u00b7 ${daysText(draft.days.length)}, ${count} ${count === 1 ? 'exercise' : 'exercises'}.`,
    action: h('div', { class: 'banner-actions' },
      h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'draft-resume' }, onclick: () => resumeDraft(app) }, 'Carry On'),
      h('button', {
        class: 'btn-text is-muted', type: 'button', dataset: { action: 'draft-discard' },
        onclick: async () => {
          if (await clearOfDraft(app)) app.update((doc) => { S.discardDraft(doc); });
        },
      }, 'Discard')),
  });
}

/* ---------------------------- choosing ---------------------------- */

/**
 * The programs as choices, one of them ticked, and after them the way to
 * build another. `onPick` is told which one was tapped; what happens then is
 * for the screen it is on to decide.
 */
export function profileChoices(app, onPick) {
  const doc = app.doc;
  const current = S.programOf(doc).id;
  return h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Program' },
    S.programsOf(doc).map((program) => {
      const on = program.id === current;
      const choice = h('button', {
        class: `choice${on ? ' is-on' : ''}${program.custom ? ' is-own' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on),
        key: program.custom ? null : `choice-${program.id}`, dataset: { profile: program.id }, onclick: () => onPick(program.id),
      },
      h('span', { class: 'choice-mark' }, on ? icon('check', 18) : null),
      h('span', { class: 'choice-text' },
        h('span', { class: 'choice-name' }, program.name),
        h('span', { class: 'choice-about' }, program.about),
        h('span', { class: 'choice-days' }, `${program.days.map((day) => day.name).join(' \u00b7 ')}`),
        h('span', { class: 'choice-sets' }, `${daysText(program.days.length)} \u00b7 ${setsText(setsOf(program))} a week`)));
      if (!program.custom) return choice;
      // One of the owner's own can be changed: the way to do it sits in the corner of its pane.
      return h('div', { class: 'choice-wrap', key: `choice-${program.id}` },
        choice,
        h('button', {
          class: 'choice-edit', type: 'button', 'aria-label': `Edit ${program.name}`, dataset: { action: 'edit-program', program: program.id },
          onclick: () => editProgram(app, program.id),
        }, icon('edit', 18), 'Edit'));
    }),
    h('button', { class: 'choice is-new', type: 'button', key: 'choice-new', dataset: { action: 'new-program' }, onclick: () => newProgram(app) },
      h('span', { class: 'choice-mark is-plus' }, icon('plus', 18)),
      h('span', { class: 'choice-text' },
        h('span', { class: 'choice-name' }, 'Build Your Own'),
        h('span', { class: 'choice-about' }, 'Choose your own exercises from the library, day by day, and set the sets and reps for each.'))));
}

/** At set-up there is nothing to lose, so a tap is the choice. */
export function profileSetup(app) {
  return [
    draftBanner(app),
    profileChoices(app, (id) => app.update((doc) => { S.setProfile(doc, id); })),
  ];
}

/** The row in Settings, and at the foot of the Program tab. */
export function profileRow(app) {
  return row({
    title: 'Program', lead: icon('program', 24), value: S.programOf(app.doc).name,
    action: 'profile', onClick: () => app.go({ name: 'profile' }),
  });
}

/** Follow a program, with a question first when there is a log behind the change. Resolves true when it is followed. */
export async function followProgram(app, id) {
  const doc = app.doc;
  if (id === S.programOf(doc).id) return true;
  const program = S.programsOf(doc).find((p) => p.id === id);
  if (!program) return false;
  if (doc.activeSession) { toast('Finish your workout first'); return false; }
  // With a log behind it the change is worth a question; on an empty one a tap is enough.
  if (doc.sessions.length) {
    const ok = await confirmSheet({
      title: `Follow ${program.name}?`,
      message: `Your log, your weights and your swaps are kept. Your next workout will be ${program.days[0].name}, the first day of ${program.name}.`,
      confirm: `Follow ${program.name}`,
    });
    if (!ok) return false;
  }
  let done = false;
  app.update((d) => { done = S.setProfile(d, id); });
  if (done) toast(`Now following ${program.name}`);
  return done;
}

export function profileScreen(app) {
  const busy = Boolean(app.doc.activeSession);
  return {
    key: 'profile',
    bar: navBar({ title: 'Program', onBack: () => app.back(), backLabel: 'the last screen' }),
    body: [
      draftBanner(app),
      section(null,
        profileChoices(app, (id) => followProgram(app, id)),
        busy ? note('A workout is in progress. Finish it before you change the program.') : null,
        note('Every program runs on the same equipment and adds weight by the same rules. A lift that is in more than one keeps one record, so nothing starts again.'),
        note('Workouts you have logged stay in Progress whichever program you follow.')),
      section(null, group(row({
        title: 'Exercise Library', lead: icon('library', 24), action: 'library',
        sub: 'Every exercise, how it is done, and why it is here',
        onClick: () => openLibrary(app),
      }))),
    ],
  };
}
