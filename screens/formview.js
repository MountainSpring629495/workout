/**
 * Proper form on the page: the drawing of an exercise, and its movement.
 *
 * When a drawing appears it goes through the repetition a few times and then
 * rests at the start, so nothing on the screen moves for longer than it takes
 * to show the lift. A tap plays it again. A phone that asks for less motion is
 * given both ends of the repetition in one still picture instead.
 *
 * The screens are rebuilt on every change and the live page is updated from
 * the new tree, so nothing here holds on to an element. The clock keeps, per
 * exercise, when its drawing last started moving; each frame the drawings that
 * are on the page are found again and their shapes are given their numbers.
 */

import { h, s } from '../ui.js';
import { PLAYS, REP_MS, formBox, formNote, formParts, formStill, hasForm, motionAt } from '../form.js';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Exercise id -> when its drawing started moving, on the clock the frames are timed by. */
const started = new Map();
let frame = 0;

/** Where the repetition of an exercise is at `now`: 0 at the start, 1 at the far end. Resting, it is 0. */
function progress(id, now) {
  const since = now - (started.get(id) ?? -Infinity);
  return since >= 0 && since < PLAYS * REP_MS ? motionAt(since) : 0;
}

const resting = (id, now) => !(now - (started.get(id) ?? -Infinity) < PLAYS * REP_MS);

function shape(part) {
  const { tag, cls, ...numbers } = part;
  return s(tag, { class: cls, ...numbers });
}

function tick(now) {
  frame = 0;
  let moving = false;
  // Less motion asked for while a drawing was moving (in a sheet, which is not redrawn): it goes back to its start and stays.
  const quiet = reduced();
  for (const svg of document.querySelectorAll('svg.form.is-moving')) {
    const id = svg.dataset.form;
    const parts = formParts(id, quiet ? 0 : progress(id, now));
    if (!parts || parts.length !== svg.childElementCount) continue;
    for (let i = 0; i < parts.length; i++) {
      const el = svg.children[i];
      const part = parts[i];
      for (const key in part) {
        if (key === 'tag' || key === 'cls') continue;
        const value = String(part[key]);
        if (el.getAttribute(key) !== value) el.setAttribute(key, value);
      }
    }
    if (!quiet && !resting(id, now)) moving = true;
  }
  if (moving) frame = requestAnimationFrame(tick);
}

function run() {
  if (!frame) frame = requestAnimationFrame(tick);
}

/** Show the movement of an exercise again, from the start. */
export function replayForm(exerciseId) {
  if (!hasForm(exerciseId) || reduced()) return;
  started.set(exerciseId, performance.now());
  run();
}

/**
 * The drawing as something to tap: a button that plays the movement again.
 * Where nothing moves there is nothing to play, so it is not a button then.
 * Null where the exercise has no drawing.
 */
export function formButton(exercise, cls) {
  const figure = formFigure(exercise.id, { label: `How the ${exercise.name} moves` });
  if (!figure) return null;
  const note = formNote(exercise.id);
  const inside = [figure, note ? h('span', { class: 'form-note' }, note) : null];
  if (figure.classList.contains('is-still')) return h('div', { class: cls }, inside);
  return h('button', {
    class: cls, type: 'button', 'aria-label': `Play the ${exercise.name} again`, dataset: { action: 'replay' },
    onclick: () => replayForm(exercise.id),
  }, inside);
}

/**
 * How a lift moves, beside how it is set up: the drawing on the left, the
 * set-up line on the right. Where there is no drawing the line stands alone.
 */
export function formWell(exercise) {
  const figure = formButton(exercise, 'form-play');
  const setup = h('p', { class: 'form-setup' }, h('strong', null, 'Setup'), exercise.setup);
  return h('div', { class: `form-well${figure ? '' : ' is-plain'}` }, figure, setup);
}

/**
 * The drawing of an exercise, or null where there is none. It starts moving
 * when it comes onto the page, not each time the page is redrawn around it.
 */
export function formFigure(exerciseId, { label } = {}) {
  if (!hasForm(exerciseId)) return null;
  const moving = !reduced();
  let parts;
  if (moving) {
    const now = performance.now();
    // New to the page: nothing is showing it in motion yet, bar a sheet that is on its way out.
    // One that is already there carries on from where it is.
    const showing = [...document.querySelectorAll(`svg.form.is-moving[data-form="${exerciseId}"]`)]
      .some((el) => !el.closest('.sheet-backdrop:not(.is-open)'));
    if (!showing) started.set(exerciseId, now);
    parts = formParts(exerciseId, progress(exerciseId, now));
    run();
  } else {
    parts = formStill(exerciseId);
  }
  return s('svg', {
    class: `form${moving ? ' is-moving' : ' is-still'}`, viewBox: formBox(exerciseId).join(' '),
    role: 'img', 'aria-label': label || 'How the exercise moves', focusable: 'false', dataset: { form: exerciseId },
  }, parts.map(shape));
}

/**
 * The drawing as a small still picture: where the repetition starts, with the
 * far end faint behind it. For a list of many exercises, where nothing should
 * be moving. Null where the exercise has no drawing.
 */
export function formThumb(exerciseId) {
  const parts = formStill(exerciseId);
  if (!parts) return null;
  return s('svg', {
    class: 'form is-still is-thumb', viewBox: formBox(exerciseId).join(' '),
    'aria-hidden': 'true', focusable: 'false', dataset: { form: exerciseId },
  }, parts.map(shape));
}
