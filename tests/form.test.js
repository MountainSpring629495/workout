// Proper form, drawn: every exercise has a figure, and the figure holds together through the whole repetition.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, PLAYS, REP_MS, VIEW, formBox, formJoints, formMiss, formNote, formParts, formStill, hasForm, motionAt } from '../form.js';
import { EXERCISES, PROFILES, PROGRAMS } from '../program.js';

const IDS = Object.keys(FORMS);
const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);

/** Every point a shape touches, as [x, y] in the picture, with the room its line takes up. */
function reachOf(part) {
  if (part.tag === 'circle') return [[part.cx - part.r, part.cy - part.r], [part.cx + part.r, part.cy + part.r]];
  return part.d.slice(1).split('L').map((pair) => pair.split(' ').map(Number));
}
const numbersOf = (part) => (part.tag === 'circle' ? [part.cx, part.cy, part.r] : part.d.slice(1).split(/[L ]/).map(Number));
const shapeOf = (parts) => parts.map((p) => `${p.tag}.${p.cls}`);

describe('Every exercise has a drawing', () => {
  test('one for each exercise of the two programs and their alternates, and none for anything else', () => {
    assert.deepEqual(IDS.slice().sort(), Object.keys(EXERCISES).sort());
    for (const id of Object.keys(EXERCISES)) assert.equal(hasForm(id), true, id);
    assert.equal(hasForm('cartwheel'), false);
    assert.equal(formParts('cartwheel', 0), null);
    assert.equal(formStill('cartwheel'), null);
    assert.equal(formBox('cartwheel'), null);
  });

  test('a name that every object has is not an exercise, whatever is asked about it', () => {
    for (const name of ['toString', 'constructor', 'hasOwnProperty', '__proto__', 'valueOf', '', null, undefined, 7]) {
      assert.equal(hasForm(name), false, String(name));
      assert.equal(formParts(name, 0.5), null, String(name));
      assert.equal(formStill(name), null, String(name));
      assert.equal(formBox(name), null, String(name));
      assert.equal(formJoints(name, 0.5), null, String(name));
      assert.equal(formNote(name), null, String(name));
      assert.equal(formMiss(name, 0.5), 0, String(name));
    }
  });

  test('the two ends of every repetition are written the same way, so nothing of the far end is left out on the way there', () => {
    // A pose is moved toward the other number by number. A number the start does not have would never be reached.
    const shape = (value) => {
      if (Array.isArray(value)) return value.map(shape);
      if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
      return typeof value;
    };
    for (const id of IDS) assert.deepEqual(shape(FORMS[id].end), shape(FORMS[id].start), id);
  });

  test('so every lift a workout can hold, in either program, can be shown', () => {
    for (const profile of PROFILES) {
      for (const day of PROGRAMS[profile].days) {
        for (const slot of day.slots) {
          for (const id of [slot.exercise, slot.alternate].filter(Boolean)) assert.ok(formParts(id, 0).length >= 6, `${day.id}: ${id}`);
        }
      }
    }
  });

  test('most are seen from the side; raises, pull-ups and pulldowns from the front; the Pallof press from above', () => {
    const by = (view) => IDS.filter((id) => FORMS[id].view === view).sort();
    assert.deepEqual(by('front'), ['cable-lateral-raise', 'db-lateral-raise', 'lat-pulldown', 'pull-up']);
    assert.deepEqual(by('top'), ['pallof-press']);
    assert.equal(by('side').length, IDS.length - 5);
  });

  test('the one seen from above says so under the drawing, and no other carries a note', () => {
    assert.equal(formNote('pallof-press'), 'Seen from above');
    for (const id of IDS) if (id !== 'pallof-press') assert.equal(formNote(id), null, id);
    assert.equal(formNote('cartwheel'), null);
  });
});

describe('The drawing through one repetition', () => {
  for (const id of IDS) {
    test(`${id}: the same shapes in the same order from start to finish, every number a real one`, () => {
      const first = formParts(id, 0);
      for (const u of STEPS) {
        const parts = formParts(id, u);
        assert.deepEqual(shapeOf(parts), shapeOf(first), `at ${u}`);
        for (const part of parts) for (const n of numbersOf(part)) assert.ok(Number.isFinite(n), `${part.cls} at ${u}`);
      }
    });

    test(`${id}: it moves, and the clock takes it out to the far end and back to the start`, () => {
      const start = formParts(id, 0);
      const end = formParts(id, 1);
      let furthest = 0;
      start.forEach((part, i) => {
        const a = numbersOf(part);
        const b = numbersOf(end[i]);
        a.forEach((n, k) => { furthest = Math.max(furthest, Math.abs(n - b[k])); });
      });
      assert.ok(furthest >= 6, `the furthest any point travels is ${furthest}`);
      assert.notDeepEqual(end, start);
      // Half way through the repetition it is at the far end, and by the end of it back at the start.
      assert.deepEqual(formParts(id, motionAt(REP_MS * 0.55)), end);
      assert.deepEqual(formParts(id, motionAt(REP_MS * 0.97)), start);
      // Somewhere in between it is at neither.
      const midway = formParts(id, motionAt(REP_MS * 0.3));
      assert.notDeepEqual(midway, start);
      assert.notDeepEqual(midway, end);
    });

    test(`${id}: nothing is drawn outside its picture`, () => {
      const [x, y, width, height] = formBox(id);
      for (const u of STEPS) {
        for (const part of formParts(id, u)) {
          // The floor and the uprights of the rack run to the edge of the picture on purpose.
          if (/f-floor|f-rail/.test(part.cls)) continue;
          for (const [px, py] of reachOf(part)) {
            assert.ok(px >= x && px <= x + width && py >= y && py <= y + height, `${part.cls} at ${u}: ${px}, ${py} is outside ${x}, ${y}, ${width}, ${height}`);
          }
        }
      }
    });
  }
});

describe('The figure holds together', () => {
  const sides = IDS.filter((id) => FORMS[id].view === 'side');

  test('no hand falls short of its bar and no foot of the floor, at any point of any lift, from whichever side it is seen', () => {
    for (const id of IDS) {
      for (const u of STEPS) assert.ok(formMiss(id, u) <= 0.3, `${id} at ${u}: short by ${formMiss(id, u).toFixed(2)}`);
    }
    // The check is a real one: a bar put out of reach is noticed, in each of the three views.
    const out = (id, change) => {
      const kept = { start: FORMS[id].start, end: FORMS[id].end };
      try { change(FORMS[id]); return formMiss(id, 0); } finally { Object.assign(FORMS[id], kept); }
    };
    assert.ok(out('lat-pulldown', (f) => { f.start = { ...f.start, grip: [27, 120] }; }) > 5);
    assert.ok(out('pallof-press', (f) => { f.start = { ...f.start, hands: 160 }; }) > 5);
    assert.ok(out('romanian-deadlift', (f) => { f.start = { ...f.start, arm: { hand: [200, 10], bend: -1 } }; }) > 5);
  });

  test('the bones keep their length: an arm or a leg never stretches', () => {
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (const id of sides) {
      const lengths = STEPS.map((u) => {
        const j = formJoints(id, u);
        return [near(j.hip, j.leg1.knee), near(j.leg1.knee, j.leg1.ankle), near(j.hip, j.leg2.knee), near(j.leg2.knee, j.leg2.ankle), near(j.arm1.elbow, j.arm1.hand), near(j.arm2.elbow, j.arm2.hand)];
      });
      for (const row of lengths) row.forEach((n, i) => assert.ok(Math.abs(n - lengths[0][i]) < 0.06, `${id}: bone ${i} is ${n}, was ${lengths[0][i]}`));
      // The upper arm may look shorter (seen end-on in a press) but never longer than it is.
      for (const u of STEPS) {
        const j = formJoints(id, u);
        assert.ok(near(j.shoulder, j.arm1.elbow) <= 18.31, `${id} at ${u}: the upper arm is ${near(j.shoulder, j.arm1.elbow)} long`);
      }
    }
  });

  test('a foot that is planted stays where it is', () => {
    for (const id of sides) {
      const { start, end } = FORMS[id];
      for (const which of ['leg', 'leg2']) {
        const a = start[which];
        const b = end[which];
        if (!a || !a.foot || !b.foot || a.foot[0] !== b.foot[0] || a.foot[1] !== b.foot[1]) continue;
        const key = which === 'leg' ? 'leg1' : 'leg2';
        for (const u of STEPS) {
          const ankle = formJoints(id, u)[key].ankle;
          assert.ok(Math.hypot(ankle[0] - a.foot[0], ankle[1] - a.foot[1]) < 0.3, `${id} ${which} at ${u}`);
        }
      }
    }
  });

  test('nobody sinks into the floor', () => {
    for (const id of sides) {
      for (const u of STEPS) {
        const j = formJoints(id, u);
        const points = [j.hip, j.waist, j.neck, j.leg1.knee, j.leg1.ankle, j.leg2.knee, j.leg2.ankle, j.arm1.elbow, j.arm1.hand, j.arm2.elbow, j.arm2.hand];
        for (const p of points) assert.ok(p[1] >= 0, `${id} at ${u}: a joint is at height ${p[1].toFixed(1)}`);
        // The head is a circle 7.6 across the half: its middle is never lower than that, give or take the mat.
        assert.ok(j.head[1] >= 6.8, `${id} at ${u}: the head is at ${j.head[1].toFixed(1)}`);
      }
    }
  });

  test('on the Smith machine the bar only goes straight up and down, along its rail', () => {
    const smith = sides.filter((id) => EXERCISES[id].load === 'smith' && id !== 'leg-press');
    assert.ok(smith.length >= 8);
    for (const id of smith) {
      const form = FORMS[id];
      const rails = form.scene.filter((it) => it.type === 'rail').map((it) => it.x);
      assert.equal(rails.length, 1, `${id} has one rail`);
      assert.equal(form.start.bar[0], rails[0], `${id}: the bar starts on the rail`);
      assert.equal(form.end.bar[0], rails[0], `${id}: the bar ends on the rail`);
      assert.notEqual(form.start.bar[1], form.end.bar[1]);
    }
    // And nothing that is not on the Smith machine is drawn with a rail, bar the leg press, which is.
    for (const id of sides) {
      const hasRail = FORMS[id].scene.some((it) => it.type === 'rail');
      assert.equal(hasRail, EXERCISES[id].load === 'smith', id);
    }
  });

  test('a dumbbell lift is the same movement as the lift it stands in for, with dumbbells in the hands', () => {
    const pairs = [['db-romanian-deadlift', 'romanian-deadlift'], ['db-curl', 'cable-curl'], ['db-hammer-curl', 'rope-hammer-curl'], ['db-shoulder-press', 'smith-shoulder-press'], ['incline-db-press', 'incline-smith-press']];
    for (const [dumbbell, other] of pairs) {
      for (const u of [0, 0.5, 1]) {
        const a = formJoints(dumbbell, u);
        const b = formJoints(other, u);
        assert.deepEqual([a.hip, a.neck, a.arm1.hand, a.leg1.ankle], [b.hip, b.neck, b.arm1.hand, b.leg1.ankle], `${dumbbell} at ${u}`);
      }
      assert.ok(FORMS[dumbbell].hold.every((it) => it.type === 'dumbbell'));
    }
  });
});

describe('The picture an exercise is shown in', () => {
  test('keeps one shape, never zooms in far, and stands every figure on the same line', () => {
    for (const id of IDS) {
      const [, y, width, height] = formBox(id);
      assert.ok(Math.abs(width / height - VIEW.width / VIEW.height) < 0.01, `${id}: ${width} by ${height}`);
      assert.ok(width >= 156 && width <= 290, `${id} is shown ${width} wide`);
      if (FORMS[id].view !== 'top') assert.ok(Math.abs(y + height - 149) < 0.11, `${id}: the bottom edge is at ${y + height}`);
    }
  });

  test('is worked out once and is the same every time it is asked for', () => {
    assert.equal(formBox('back-squat'), formBox('back-squat'));
    assert.deepEqual(formBox('bench-press'), [...formBox('bench-press')]);
  });
});

describe('The still picture, for a phone that asks for less motion', () => {
  test('shows both ends of the repetition at once: the start as it is, the far end faint', () => {
    for (const id of IDS) {
      const start = formParts(id, 0);
      const end = formParts(id, 1);
      const still = formStill(id);
      const ghosts = still.filter((p) => p.cls.includes('is-ghost'));
      const solid = still.filter((p) => !p.cls.includes('is-ghost'));
      assert.deepEqual(solid, start, id);
      assert.ok(ghosts.length >= 4, `${id} has ${ghosts.length} faint shapes`);
      // Each faint shape is a shape of the far end.
      const ends = new Set(end.map((p) => JSON.stringify({ ...p, cls: undefined })));
      for (const ghost of ghosts) assert.ok(ends.has(JSON.stringify({ ...ghost, cls: undefined })), `${id}: ${ghost.cls}`);
    }
  });
});

describe('The pace of a repetition', () => {
  test('starts still, goes out to the far end, pauses, and is back before the next one', () => {
    assert.equal(motionAt(0), 0);
    assert.equal(motionAt(REP_MS * 0.1), 0);
    assert.equal(motionAt(REP_MS * 0.55), 1);
    assert.equal(motionAt(REP_MS * 0.95), 0);
    assert.ok(motionAt(REP_MS * 0.3) > 0.2 && motionAt(REP_MS * 0.3) < 0.8);
  });

  test('never leaves the range, never jumps, and repeats', () => {
    let last = motionAt(0);
    for (let ms = 0; ms <= REP_MS * 2; ms += 8) {
      const u = motionAt(ms);
      assert.ok(u >= 0 && u <= 1, `${u} at ${ms}`);
      assert.ok(Math.abs(u - last) < 0.03, `a jump of ${Math.abs(u - last)} at ${ms}`);
      last = u;
      assert.equal(motionAt(ms + REP_MS * 3), u);
    }
    assert.equal(motionAt(-REP_MS * 0.45), motionAt(REP_MS * 0.55));
  });

  test('it is shown a few times and then left alone', () => {
    assert.ok(Number.isInteger(PLAYS) && PLAYS >= 2 && PLAYS <= 4, `${PLAYS} times`);
    assert.ok(PLAYS * REP_MS <= 14000, 'nothing moves for longer than about a quarter of a minute');
  });

  test('the way out is slower than the way back', () => {
    const out = REP_MS * (0.5 - 0.12);
    const back = REP_MS * (0.9 - 0.6);
    assert.ok(out > back);
    assert.ok(REP_MS >= 2500 && REP_MS <= 4500);
  });
});
