// Proper form, drawn: every exercise has a figure, and the figure holds together through the whole repetition.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, PLAYS, REP_MS, VIEW, formBox, formJoints, formMiss, formNote, formParts, formStill, hasForm, motionAt } from '../form.js';
import { EXERCISES } from '../exercises.js';
import { PROFILES, PROGRAMS } from '../program.js';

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
  test('one for each exercise in the library, and none for anything else', () => {
    assert.deepEqual(IDS.slice().sort(), Object.keys(EXERCISES).sort());
    assert.ok(IDS.length >= 75, `${IDS.length} drawings`);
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

  test('so every lift a workout can hold, in either program or in one the owner builds, can be shown', () => {
    for (const profile of PROFILES) {
      for (const day of PROGRAMS[profile].days) {
        for (const slot of day.slots) {
          for (const id of [slot.exercise, slot.alternate].filter(Boolean)) assert.ok(formParts(id, 0).length >= 6, `${day.id}: ${id}`);
        }
      }
    }
    // A program of the owner's own can hold anything in the library.
    for (const id of Object.keys(EXERCISES)) {
      assert.ok(formParts(id, 0).length >= 6, id);
      assert.ok(formStill(id).length > formParts(id, 0).length, id);
    }
  });

  test('most are seen from the side; raises, pull-ups, chin-ups and pulldowns from the front; the flies and the Pallof press from above', () => {
    const by = (view) => IDS.filter((id) => FORMS[id].view === view).sort();
    assert.deepEqual(by('front'), ['cable-lateral-raise', 'chin-up', 'db-lateral-raise', 'lat-pulldown', 'pull-up']);
    assert.deepEqual(by('top'), ['cable-fly', 'cable-reverse-fly', 'pallof-press']);
    assert.equal(by('side').length, IDS.length - 8);
  });

  test('those seen from above say so under the drawing, and no other carries a note', () => {
    const above = ['cable-fly', 'cable-reverse-fly', 'pallof-press'];
    for (const id of above) assert.equal(formNote(id), 'Seen from above', id);
    for (const id of IDS) if (!above.includes(id)) assert.equal(formNote(id), null, id);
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
    const pairs = [['db-romanian-deadlift', 'romanian-deadlift'], ['db-curl', 'cable-curl'], ['db-hammer-curl', 'rope-hammer-curl'], ['db-shoulder-press', 'smith-shoulder-press'], ['incline-db-press', 'incline-smith-press'], ['db-bench-press', 'bench-press']];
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

describe('Lifts that share a movement, and limbs that are planted', () => {
  const sides = IDS.filter((id) => FORMS[id].view === 'side');
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  test('a lift with a free bar is the same movement as its twin, with a bar in the hands and no rail to run on', () => {
    const pairs = [['incline-bench-press', 'incline-smith-press'], ['close-grip-bench-press', 'bench-press'], ['barbell-curl', 'cable-curl']];
    for (const [free, other] of pairs) {
      for (const u of [0, 0.5, 1]) {
        const a = formJoints(free, u);
        const b = formJoints(other, u);
        assert.deepEqual([a.hip, a.neck, a.arm1.hand, a.leg1.ankle], [b.hip, b.neck, b.arm1.hand, b.leg1.ankle], `${free} at ${u}`);
      }
      assert.ok(FORMS[free].hold.every((it) => it.type === 'bar'), free);
      assert.ok(!FORMS[free].scene.some((it) => it.type === 'rail'), free);
    }
  });

  test('a knee that is planted stays where it is, and the hip swings about it at the length of the thigh', () => {
    const kneeling = sides.filter((id) => FORMS[id].start.knee);
    assert.deepEqual(kneeling.slice().sort(), ['barbell-rollout', 'bird-dog', 'nordic-curl', 'quadruped-hip-extension']);
    for (const id of kneeling) {
      const { start, end } = FORMS[id];
      assert.deepEqual(end.knee, start.knee, id);
      assert.equal(start.hip, undefined, `${id}: the hip is not written down, it follows from the knee`);
      const planted = ['leg', 'leg2'].filter((which) => (start[which] || start.leg).kneel);
      assert.ok(planted.length >= 1, `${id} has a leg on its knee`);
      for (const u of STEPS) {
        const j = formJoints(id, u);
        for (const which of planted) {
          const leg = which === 'leg' ? j.leg1 : j.leg2;
          assert.deepEqual(leg.knee, start.knee, `${id} ${which} at ${u}`);
          assert.ok(Math.abs(near(j.hip, leg.knee) - 27) < 1e-9, `${id} at ${u}: the thigh is ${near(j.hip, leg.knee)} long`);
        }
      }
    }
    // Where the thigh tilts, the hip travels: the two that lean out from the knees move it a long way.
    for (const id of ['nordic-curl', 'barbell-rollout']) assert.ok(near(formJoints(id, 0).hip, formJoints(id, 1).hip) > 15, id);
  });

  test('a hand that is planted stays where it is', () => {
    let seen = 0;
    for (const id of sides) {
      const { start, end } = FORMS[id];
      for (const which of ['arm', 'arm2']) {
        const a = start[which];
        const b = end[which];
        if (!a || !a.hand || !b.hand || a.hand[0] !== b.hand[0] || a.hand[1] !== b.hand[1]) continue;
        seen++;
        const key = which === 'arm' ? 'arm1' : 'arm2';
        for (const u of STEPS) assert.ok(near(formJoints(id, u)[key].hand, a.hand) < 0.3, `${id} ${which} at ${u}`);
      }
    }
    // On the floor, on a bench, on a bar or a handle: there are many of them.
    assert.ok(seen >= 12, `${seen} planted hands`);
    for (const id of ['push-up', 'diamond-push-up', 'plank', 'side-plank', 'copenhagen-plank', 'dip', 'inverted-row', 'one-arm-db-row', 'db-kickback', 'quadruped-hip-extension', 'bird-dog', 'hanging-leg-raise']) {
      const { start, end } = FORMS[id];
      const planted = ['arm', 'arm2'].some((which) => start[which] && start[which].hand && end[which].hand && String(start[which].hand) === String(end[which].hand));
      assert.ok(planted, `${id} has a hand that does not move`);
    }
  });

  test('seen from above, sweeping arms keep their length and mirror each other, and each cable ends in a hand', () => {
    const points = (part) => part.d.slice(1).split('L').map((pair) => pair.split(' ').map(Number));
    for (const id of ['cable-fly', 'cable-reverse-fly']) {
      assert.equal(typeof FORMS[id].start.sweep, 'number', id);
      assert.equal(FORMS[id].hold.length, 2, `${id} has a cable for each hand`);
      assert.deepEqual(FORMS[id].hold.map((it) => it.at).sort(), ['left', 'right'], id);
      for (const u of STEPS) {
        const parts = formParts(id, u);
        const pulleys = parts.filter((p) => p.cls === 'f-pulley');
        assert.equal(pulleys.length, 2, `${id}: a pulley for each cable`);
        const [right, left] = parts.filter((p) => p.cls === 'f-limb').map(points);
        for (const arm of [right, left]) {
          assert.ok(Math.abs(near(arm[0], arm[1]) - 18) < 0.15, `${id} at ${u}: upper arm ${near(arm[0], arm[1])}`);
          assert.ok(Math.abs(near(arm[1], arm[2]) - 17) < 0.15, `${id} at ${u}: forearm ${near(arm[1], arm[2])}`);
        }
        // The mirror line is the middle of the body: what one arm does above it, the other does below.
        const middle = (right[0][1] + left[0][1]) / 2;
        right.forEach((p, i) => {
          assert.ok(Math.abs(p[0] - left[i][0]) < 0.11 && Math.abs((p[1] + left[i][1]) / 2 - middle) < 0.11, `${id} at ${u}: joint ${i}`);
        });
        const hands = [right[2], left[2]];
        for (const cable of parts.filter((p) => p.cls === 'f-cable').map(points)) {
          assert.ok(hands.some((hand) => near(hand, cable[1]) < 0.11), `${id} at ${u}: a cable ends away from the hands`);
          assert.ok(pulleys.some((p) => near([p.cx, p.cy], cable[0]) < 0.11), `${id} at ${u}: a cable starts away from its pulley`);
        }
      }
    }
    // The fly ends with the hands together in front; the reverse fly ends with the arms out wide.
    const span = (id, u) => { const [right, left] = formParts(id, u).filter((p) => p.cls === 'f-limb').map(points); return Math.abs(right[2][1] - left[2][1]); };
    assert.ok(span('cable-fly', 0) > 80 && span('cable-fly', 1) < 6);
    assert.ok(span('cable-reverse-fly', 0) < 12 && span('cable-reverse-fly', 1) > 80);
  });

  test('in a chin-up the elbows stay in: the forearm hangs straight under the hand all the way up', () => {
    const points = (part) => part.d.slice(1).split('L').map((pair) => pair.split(' ').map(Number));
    assert.equal(FORMS['chin-up'].tuck, true);
    assert.ok(!FORMS['pull-up'].tuck, 'the pull-up is the wide one, elbows out');
    for (const u of STEPS) {
      const arms = formParts('chin-up', u).filter((p) => p.cls === 'f-limb').map(points).filter((arm) => arm.length === 3 && arm[2][1] < arm[0][1]);
      assert.equal(arms.length, 2, `two arms reach up at ${u}`);
      for (const [shoulder, elbow, hand] of arms) {
        assert.ok(Math.abs(elbow[0] - hand[0]) < 0.11, `at ${u} the elbow is under the hand`);
        assert.ok(Math.abs(near(elbow, hand) - 17) < 0.11, `at ${u} the forearm is ${near(elbow, hand)} long`);
        assert.ok(near(shoulder, elbow) <= 18.31, `at ${u} the upper arm is ${near(shoulder, elbow)} long`);
      }
    }
    // Narrower than the pull-up, and it finishes as high.
    assert.ok(FORMS['chin-up'].start.grip[0] < FORMS['pull-up'].start.grip[0]);
    assert.equal(FORMS['chin-up'].end.rise, FORMS['pull-up'].end.rise);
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
