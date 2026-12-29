/**
 * Proper form, drawn. For every exercise there is a figure and the two ends of
 * one repetition: where it starts and where it turns round. The figure is
 * posed at any point between them, so the screen can play the movement or, for
 * a phone that asks for less motion, show both ends at once.
 *
 * Pure geometry and data. No DOM, no clock: `formParts(id, u)` returns what to
 * draw at `u` (0 at the start of the repetition, 1 where it turns round) as a
 * flat list of shapes, always the same shapes in the same order, so a picture
 * that is already on the screen is moved by changing its numbers.
 *
 * The drawings are original: a jointed figure of plain strokes, built here.
 *
 * A pose is written in the figure's own space: x to the right, y up from the
 * floor, in the same units as the body. Most exercises are seen from the
 * side, facing right. A limb is either told where its end is (`hand`, `foot`)
 * and bends to reach it, or is given its two angles outright (`upper` and
 * `fore`, `thigh` and `shin`): 0 is straight down, 90 forward, 180 straight up.
 */

export const VIEW = { width: 240, height: 150 };

/** Where the floor is in the picture. */
const FLOOR = 138;

/** The body, in the picture's units. Standing, the figure is about 110 tall. */
const B = { torso: 34, neck: 4.6, head: 7.6, upper: 18, fore: 17, thigh: 27, shin: 26, foot: 10, ankle: 3.4 };

/** The height of the hips when standing, knees not quite locked. */
const STAND = B.ankle + B.shin + B.thigh - 0.8;

const rad = (deg) => (deg * Math.PI) / 180;
const dir = (deg) => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
const up = (deg) => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r1 = (n) => Math.round(n * 10) / 10;

/** A point of the figure's space as a point of the picture. */
const px = (p) => `${r1(p[0])} ${r1(FLOOR - p[1])}`;
const line = (points) => `M${points.map(px).join('L')}`;

/**
 * Two bones from `root` that end at `target`. `bend` says which side the joint
 * goes to: +1 is anticlockwise from the line to the target, -1 clockwise. A
 * target out of reach is met as nearly as the bones allow, and `miss` says by
 * how much, which the tests hold to nothing.
 */
function reach(root, target, a, b, bend) {
  const span = dist(root, target);
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, span));
  const base = Math.atan2(target[1] - root[1], target[0] - root[0]);
  const inner = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  return {
    mid: [root[0] + a * Math.cos(base + bend * inner), root[1] + a * Math.sin(base + bend * inner)],
    end: [root[0] + d * Math.cos(base), root[1] + d * Math.sin(base)],
    miss: Math.abs(span - d),
  };
}

/* ------------------------------------------------------------------ */
/* Between two poses                                                   */
/* ------------------------------------------------------------------ */

/** Every number of `a` moved toward the same number of `b`. Anything else is taken from `a`. */
function between(a, b, u) {
  if (typeof a === 'number') return typeof b === 'number' ? a + (b - a) * u : a;
  if (Array.isArray(a)) return a.map((item, i) => between(item, b ? b[i] : undefined, u));
  if (a && typeof a === 'object') {
    const out = {};
    for (const key of Object.keys(a)) out[key] = between(a[key], b ? b[key] : undefined, u);
    return out;
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* The figure seen from the side                                       */
/* ------------------------------------------------------------------ */

function solveSide(pose) {
  const hip = pose.hip;
  const lean = pose.lean || 0;
  const curl = pose.curl || 0;
  // The spine is two halves, so that a crunch can round it.
  const waist = add(hip, up(lean), B.torso / 2);
  const neck = add(waist, up(lean + curl), B.torso / 2);
  const shoulder = add(waist, up(lean + curl), B.torso / 2 - 2.5);
  const head = add(neck, up(lean + curl + (pose.head || 0)), B.neck + B.head);
  let miss = 0;

  const arm = (spec) => {
    if (spec.hand && spec.drop != null) {
      // A press seen from the side: the forearm stays under the bar and the elbow goes out toward
      // the viewer, so the upper arm is seen end-on and is drawn as short as it then looks.
      const elbow = add(spec.hand, dir(spec.drop), B.fore);
      miss = Math.max(miss, dist(shoulder, elbow) - B.upper);
      return { elbow, hand: spec.hand };
    }
    if (spec.hand) {
      const r = reach(shoulder, spec.hand, B.upper, B.fore, spec.bend ?? -1);
      miss = Math.max(miss, r.miss);
      return { elbow: r.mid, hand: r.end };
    }
    const elbow = add(shoulder, dir(spec.upper), B.upper);
    return { elbow, hand: add(elbow, dir(spec.fore), B.fore) };
  };
  const leg = (spec) => {
    let knee;
    let ankle;
    if (spec.foot) {
      const r = reach(hip, spec.foot, B.thigh, B.shin, spec.bend ?? 1);
      miss = Math.max(miss, r.miss);
      knee = r.mid;
      ankle = r.end;
    } else {
      knee = add(hip, dir(spec.thigh), B.thigh);
      ankle = add(knee, dir(spec.shin), B.shin);
    }
    return { knee, ankle, toe: add(ankle, dir(spec.toe ?? 90), spec.short ? B.foot * 0.5 : B.foot) };
  };

  const arm1 = arm(pose.arm);
  const arm2 = arm(pose.arm2 || pose.arm);
  const leg1 = leg(pose.leg);
  const leg2 = leg(pose.leg2 || pose.leg);
  return { hip, waist, neck, shoulder, head, arm1, arm2, leg1, leg2, miss };
}

const limb = (cls, points) => ({ tag: 'path', cls, d: line(points) });
const dot = (cls, c, r) => ({ tag: 'circle', cls, cx: r1(c[0]), cy: r1(FLOOR - c[1]), r });

/** The figure itself, far limbs first so that the near ones lie over them. */
function sideFigure(j, ghost = '') {
  return [
    limb(`f-limb is-far${ghost}`, [j.hip, j.leg2.knee, j.leg2.ankle, j.leg2.toe]),
    limb(`f-limb is-far${ghost}`, [j.shoulder, j.arm2.elbow, j.arm2.hand]),
    limb(`f-torso${ghost}`, [j.hip, j.waist, j.neck]),
    dot(`f-head${ghost}`, j.head, B.head),
    limb(`f-limb${ghost}`, [j.hip, j.leg1.knee, j.leg1.ankle, j.leg1.toe]),
    limb(`f-limb${ghost}`, [j.shoulder, j.arm1.elbow, j.arm1.hand]),
  ];
}

/* ------------------------------------------------------------------ */
/* What stands around the figure, and what it holds                    */
/* ------------------------------------------------------------------ */

/** A named point of a solved pose, or a point given outright. */
function anchor(at, j, pose) {
  if (Array.isArray(at)) return at;
  switch (at) {
    case 'hand': return j.arm1.hand;
    case 'hand2': return j.arm2.hand;
    case 'foot': return j.leg1.ankle;
    case 'hip': return j.hip;
    default: return pose[at];
  }
}

/**
 * The parts that never move: drawn once, behind the figure. `box` is the part
 * of the picture that is shown, which the floor and anything upright run the
 * length of; without one they are given a length that is never looked at.
 */
function scenery(items, box) {
  const left = box ? box[0] + 8 : 14;
  const right = box ? box[0] + box[2] - 8 : 226;
  const ceiling = box ? FLOOR - box[1] + 6 : 132;
  const out = [{ tag: 'path', cls: 'f-floor', d: line([[left, 0], [right, 0]]) }];
  for (const it of items) {
    if (it.type === 'pad') out.push(limb('f-pad', [it.from, it.to]));
    else if (it.type === 'strut') out.push(limb('f-strut', [it.from, it.to]));
    else if (it.type === 'rail') out.push(limb('f-rail', [[it.x, 1], [it.x, ceiling]]));
    else if (it.type === 'post') out.push(limb('f-rail', [[it.x, 1], [it.x, it.top > 100 ? ceiling : it.top]]), dot('f-pulley', it.pulley, 3.2));
    else if (it.type === 'beam') out.push(limb('f-strut', [add(it.at, [it.wide ? -24 : -20, 0]), add(it.at, [it.wide ? 24 : 6, 0])]), dot('f-pulley', it.at, 3.2));
    else if (it.type === 'grip') out.push(limb('f-pad is-thin', [[MID - it.half, it.y], [MID + it.half, it.y]]));
    else if (it.type === 'mat') out.push(limb('f-mat', [[it.from, 1.4], [it.to, 1.4]]));
    else if (it.type === 'block') out.push(limb('f-pad', [[it.from, it.top - 2], [it.to, it.top - 2]]));
  }
  return out;
}

/** The parts that move with the figure: drawn over it, in the colour of the theme. */
function held(items, j, pose, ghost = '') {
  const out = [];
  for (const it of items) {
    const at = anchor(it.at, j, pose);
    if (it.type === 'bar') {
      out.push(dot(`f-plate${ghost}`, at, it.plate ?? 8.5), dot(`f-hub${ghost}`, at, 2.2));
    } else if (it.type === 'dumbbell') {
      out.push(dot(`f-load${ghost}`, at, 5), dot(`f-hub${ghost}`, at, 1.4));
    } else if (it.type === 'cable') {
      out.push(limb(`f-cable${ghost}`, [it.from, at]), dot(`f-load${ghost}`, at, 3.4));
    } else if (it.type === 'landmine') {
      const reachOut = dist(it.pivot, at);
      const along = [(at[0] - it.pivot[0]) / reachOut, (at[1] - it.pivot[1]) / reachOut];
      const end = add(at, along, 16);
      out.push(limb(`f-shaft${ghost}`, [it.pivot, end]), dot(`f-plate${ghost}`, add(at, along, 10), 7.5), dot(`f-hub${ghost}`, add(at, along, 10), 2));
    } else if (it.type === 'plate') {
      out.push(limb(`f-load is-line${ghost}`, [add(at, [-9, it.rise ?? 4]), add(at, [15, it.rise ?? 4])]));
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The figure seen from the front, and from above                      */
/* ------------------------------------------------------------------ */

const MID = 120;

/**
 * Facing the viewer. The arms are either raised from the sides by an angle
 * (`left`, `right`) or reach for a bar held wider than the shoulders (`grip`:
 * half its width, and its height). `rise` lifts the whole body, as in a pull-up.
 */
function frontParts(pose, form, ghost = '') {
  const seated = form.stance === 'seat';
  const hanging = form.stance === 'hang';
  const hipY = (seated ? 33.5 : STAND + 2) + (pose.rise || 0);
  const shoulderY = hipY + B.torso - 4;
  const head = [MID, hipY + B.torso + B.neck + B.head];
  let miss = 0;
  const arm = (side) => {
    const shoulder = [MID + side * 12.5, shoulderY];
    if (pose.grip) {
      const r = reach(shoulder, [MID + side * pose.grip[0], pose.grip[1]], B.upper, B.fore, -side);
      miss = Math.max(miss, r.miss);
      return { shoulder, elbow: r.mid, hand: r.end };
    }
    const raise = side < 0 ? pose.left : pose.right;
    const out = (a) => [side * Math.sin(rad(a)), -Math.cos(rad(a))];
    const elbow = add(shoulder, out(raise), B.upper);
    // The elbow keeps a little bend, as the cue asks.
    return { shoulder, elbow, hand: add(elbow, out(raise * 0.9 + 4), B.fore) };
  };
  const leg = (side) => {
    if (hanging) return [[MID + side * 6, hipY], [MID + side * 7, hipY - B.thigh - B.shin + 1], [MID + side * 10.5, hipY - B.thigh - B.shin - 6]];
    // Seated, the thighs point at the viewer: the knees show just below and outside the hips.
    if (seated) return [[MID + side * 7.5, hipY - 1], [MID + side * 12, hipY - 7.5], [MID + side * 12, ANK], [MID + side * 18, ANK]];
    return [[MID + side * 6, hipY], [MID + side * 9, ANK], [MID + side * 15, ANK]];
  };
  const left = arm(-1);
  const right = arm(1);
  const parts = [
    limb(`f-limb${ghost}`, leg(-1)),
    limb(`f-limb${ghost}`, leg(1)),
    limb(`f-torso is-wide${ghost}`, [[MID, hipY + 5], [MID, shoulderY - 3]]),
    dot(`f-head${ghost}`, head, B.head),
    limb(`f-limb${ghost}`, [left.shoulder, left.elbow, left.hand]),
    limb(`f-limb${ghost}`, [right.shoulder, right.elbow, right.hand]),
  ];
  const hands = { left: left.hand, right: right.hand };
  for (const it of form.hold) {
    if (it.type === 'dumbbell') parts.push(dot(`f-load${ghost}`, hands[it.at], 5), dot(`f-hub${ghost}`, hands[it.at], 1.4));
    else if (it.type === 'cable') parts.push(limb(`f-cable${ghost}`, [it.from, hands[it.at]]), dot(`f-load${ghost}`, hands[it.at], 3.4));
    else if (it.type === 'pulldown') {
      const y = pose.grip[1];
      parts.push(limb(`f-cable${ghost}`, [it.from, [MID, y]]), limb(`f-load is-line${ghost}`, [[MID - pose.grip[0] - 9, y], [MID + pose.grip[0] + 9, y]]));
    }
  }
  return Object.assign(parts, { miss });
}

/** From above, facing right: the hands press out from the chest while a cable pulls from one side. */
function topParts(pose, form, ghost = '') {
  const cy = 72;
  const x = 100;
  const hands = [pose.hands, cy];
  let miss = 0;
  const arm = (side) => {
    const shoulder = [x + 1, cy + side * 15];
    const r = reach(shoulder, hands, B.upper, B.fore, side);
    miss = Math.max(miss, r.miss);
    return [shoulder, r.mid, r.end];
  };
  const parts = [
    limb(`f-limb${ghost}`, arm(-1)),
    limb(`f-limb${ghost}`, arm(1)),
    limb(`f-torso is-across${ghost}`, [[x, cy - 15], [x, cy + 15]]),
    dot(`f-head is-over${ghost}`, [x + 2, cy], B.head + 0.8),
  ];
  for (const it of form.hold) {
    if (it.type === 'cable') parts.push(limb(`f-cable${ghost}`, [it.from, hands]), dot(`f-load${ghost}`, hands, 3.4));
  }
  return Object.assign(parts, { miss });
}

/* ------------------------------------------------------------------ */
/* The exercises                                                       */
/* ------------------------------------------------------------------ */

const ANK = B.ankle;
const flat = (x, extra = {}) => ({ foot: [x, ANK], ...extra });
const hang = { upper: 2, fore: 4 };

/* Benches: a pad is a thick line, a strut a thin one. */
const flatBench = (from, to, top = 27) => [
  { type: 'pad', from: [from, top - 2.6], to: [to, top - 2.6] },
  { type: 'strut', from: [from + 8, top - 5], to: [from + 8, 1] },
  { type: 'strut', from: [to - 8, top - 5], to: [to - 8, 1] },
];
const backedBench = (seatFrom, seatTo, backTop, top = 27) => [
  { type: 'pad', from: [seatFrom + 4, top - 2.6], to: [seatTo, top - 2.6] },
  { type: 'pad', from: [seatFrom, top + 2], to: backTop },
  { type: 'strut', from: [seatFrom + 6, top - 5], to: [seatFrom + 6, 1] },
  { type: 'strut', from: [seatTo - 6, top - 5], to: [seatTo - 6, 1] },
];

const side = (scene, hold, start, end) => ({ view: 'side', scene, hold, start, end });

/** A bar across the upper back, hands beside the shoulders. */
const onBack = (pose, bar) => ({ ...pose, bar, arm: { hand: add(bar, [5, -3]), bend: -1 } });
/** A bar in the hands, which reach for it. */
const inHands = (pose, bar, bend = -1) => ({ ...pose, bar, arm: { hand: bar, bend } });
/** A bar pressed straight up from the chest or the shoulders: the forearms stay upright under it. */
const pressed = (pose, bar) => ({ ...pose, bar, arm: { hand: bar, drop: 0 } });
/** Straight arms at an angle: what hangs from them goes where they go. */
const straight = (pose, angle) => ({ ...pose, arm: { upper: angle, fore: angle } });

function squat({ smith = false } = {}) {
  const feet = smith ? 120 : 115;
  const x = 112;
  return side(smith ? [{ type: 'rail', x }] : [], [{ type: 'bar', at: 'bar' }],
    onBack({ hip: [110, STAND], lean: 6, leg: flat(feet) }, [x, 86.5]),
    onBack({ hip: [smith ? 99 : 96, 31], lean: smith ? 26 : 34, leg: flat(feet) }, [x, 56.5]));
}

function hinge({ dumbbell = false } = {}) {
  return side([], [{ type: dumbbell ? 'dumbbell' : 'bar', at: 'hand' }],
    straight({ hip: [110, STAND], lean: 3, leg: flat(112) }, 5),
    straight({ hip: [99, 53], lean: 64, leg: flat(112) }, -9));
}

function bentRow({ landmine = false } = {}) {
  const pose = { hip: [101, 52], lean: 50, leg: flat(107) };
  const hold = landmine ? [{ type: 'landmine', pivot: [56, 2], at: 'bar' }] : [{ type: 'bar', at: 'bar' }];
  return side([], hold, inHands(pose, [126, 37.5], 1), inHands(pose, [120, 57], 1));
}

function benchPress({ smith = false } = {}) {
  const x = 89;
  const lying = { hip: [118, 32.8], lean: -90, leg: flat(150) };
  return side([...flatBench(58, 134), ...(smith ? [{ type: 'rail', x }] : [])], [{ type: 'bar', at: 'bar' }],
    pressed(lying, [x, 67]),
    pressed(lying, [x, 45]));
}

function inclinePress({ dumbbell = false } = {}) {
  const x = 104;
  const lying = { hip: [128, 31.5], lean: -58, leg: flat(158) };
  const scene = [...backedBench(96, 140, [84, 62]), ...(dumbbell ? [] : [{ type: 'rail', x }])];
  return side(scene, [{ type: dumbbell ? 'dumbbell' : 'bar', at: 'bar' }],
    pressed(lying, [x, 82]),
    pressed(lying, [x, 60]));
}

function shoulderPress({ dumbbell = false } = {}) {
  const x = 109;
  const seated = { hip: [106, 32.8], lean: -6, leg: flat(134) };
  const scene = [...backedBench(96, 126, [92, 70]), ...(dumbbell ? [] : [{ type: 'rail', x }])];
  return side(scene, [{ type: dumbbell ? 'dumbbell' : 'bar', at: 'bar' }],
    pressed(seated, [x, 75]),
    pressed(seated, [x, 97.8]));
}

function curl({ cable = true } = {}) {
  const standing = { hip: [106, STAND], lean: 0, leg: flat(108) };
  const hold = cable ? [{ type: 'cable', from: [160, 9], at: 'hand' }] : [{ type: 'dumbbell', at: 'hand' }];
  return side(cable ? [{ type: 'post', x: 166, top: 30, pulley: [160, 9] }] : [], hold,
    { ...standing, arm: { upper: 3, fore: 8 } },
    { ...standing, arm: { upper: 8, fore: 152 } });
}

function splitSquat({ dumbbell = false } = {}) {
  const x = 106;
  const front = flat(128);
  const rear = { foot: [82, 10.5], toe: 50, bend: 1 };
  const base = (hipY, lean) => ({ hip: [x, hipY], lean, leg: front, leg2: rear });
  if (dumbbell) {
    return side([], [{ type: 'dumbbell', at: 'hand' }],
      { ...base(51.5, 3), arm: hang },
      { ...base(27, 6), arm: hang });
  }
  return side([{ type: 'rail', x: 104 }], [{ type: 'bar', at: 'bar' }],
    onBack(base(51.5, 3), [104, 82.5]),
    onBack(base(27, 6), [104, 58]));
}

function reverseLunge({ dumbbell = false } = {}) {
  const front = flat(116);
  const start = { hip: [114, STAND], lean: 2, leg: front, leg2: { foot: [116, ANK], toe: 90, bend: 1 } };
  const end = { hip: [104, 29], lean: 14, leg: front, leg2: { foot: [72, 10.5], toe: 50, bend: 1 } };
  if (dumbbell) {
    return side([], [{ type: 'dumbbell', at: 'hand' }], { ...start, arm: hang }, { ...end, arm: { upper: 12, fore: 6 } });
  }
  return side([{ type: 'rail', x: 114 }], [{ type: 'bar', at: 'bar' }],
    onBack(start, [114, 86.5]),
    onBack(end, [114, 59]));
}

function hipThrust({ smith = false } = {}) {
  const x = 106;
  const feet = flat(131);
  const hands = (bar) => ({ hand: add(bar, [-4, 0]), bend: 1 });
  return side([...flatBench(34, 78), ...(smith ? [{ type: 'rail', x }] : [])], [{ type: 'bar', at: 'bar', plate: 9.5 }],
    { hip: [102, 12], lean: -58, head: 6, leg: feet, bar: [x, 21], arm: hands([x, 21]) },
    { hip: [104, 31], lean: -88, head: 26, leg: feet, bar: [x, 40], arm: hands([x, 40]) });
}

function lateralRaise({ cable = false } = {}) {
  const hold = cable ? [{ type: 'cable', from: [56, 9], at: 'right' }] : [{ type: 'dumbbell', at: 'left' }, { type: 'dumbbell', at: 'right' }];
  return {
    view: 'front',
    stance: 'stand',
    scene: cable ? [{ type: 'post', x: 50, top: 30, pulley: [56, 9] }] : [],
    hold,
    start: { left: cable ? 6 : 8, right: 8 },
    end: { left: cable ? 6 : 86, right: 86 },
  };
}

const HANG_BAR = [118, 128];
const hanging = (hipY, lean) => ({ hip: [118 - Math.sin(rad(lean)) * 31.5, hipY], lean });

export const FORMS = {
  /* Presses */
  'bench-press': benchPress(),
  'smith-bench-press': benchPress({ smith: true }),
  'incline-smith-press': inclinePress(),
  'incline-db-press': inclinePress({ dumbbell: true }),
  'smith-shoulder-press': shoulderPress(),
  'db-shoulder-press': shoulderPress({ dumbbell: true }),

  /* Pulls */
  'seated-cable-row': side(
    [{ type: 'post', x: 190, top: 30, pulley: [184, 12] }, { type: 'pad', from: [150, 6], to: [146, 20] }],
    [{ type: 'cable', from: [184, 12], at: 'hand' }],
    { hip: [92, 8], lean: 8, leg: { foot: [142, 12], toe: 172 }, arm: { hand: [130, 30], bend: -1 } },
    { hip: [92, 8], lean: -6, leg: { foot: [142, 12], toe: 172 }, arm: { hand: [99, 24], bend: -1 } }),
  'lat-pulldown': {
    view: 'front',
    stance: 'seat',
    scene: [{ type: 'pad', from: [MID - 25, 24.4], to: [MID + 25, 24.4] }, { type: 'strut', from: [MID, 22], to: [MID, 1] }, { type: 'beam', at: [MID, 136], wide: true }],
    hold: [{ type: 'pulldown', from: [MID, 136] }],
    start: { grip: [27, 95] },
    end: { grip: [27, 71] },
  },
  'pull-up': {
    view: 'front',
    stance: 'hang',
    scene: [{ type: 'grip', half: 40, y: 128 }],
    hold: [],
    start: { rise: 8.6, grip: [26, 128] },
    end: { rise: 30, grip: [26, 128] },
  },
  'landmine-row': bentRow({ landmine: true }),
  'bent-over-row': bentRow(),
  'face-pull': side(
    [{ type: 'post', x: 186, top: 96, pulley: [180, 86] }],
    [{ type: 'cable', from: [180, 86], at: 'hand' }],
    { hip: [100, STAND], lean: -3, leg: flat(106), leg2: flat(92), arm: { hand: [133, 86], bend: 1 } },
    { hip: [100, STAND], lean: -6, leg: flat(106), leg2: flat(92), arm: { hand: [111, 95], bend: 1 } }),

  /* Arms */
  'triceps-pushdown': side(
    [{ type: 'post', x: 152, top: 138, pulley: [145, 119] }],
    [{ type: 'cable', from: [145, 119], at: 'hand' }],
    { hip: [106, STAND], lean: 10, leg: flat(110), arm: { upper: 8, fore: 104 } },
    { hip: [106, STAND], lean: 10, leg: flat(110), arm: { upper: 8, fore: 10 } }),
  'overhead-triceps-extension': side(
    [{ type: 'post', x: 52, top: 30, pulley: [58, 9] }],
    [{ type: 'cable', from: [58, 9], at: 'hand' }],
    { hip: [110, STAND - 1.5], lean: 14, leg: flat(122), leg2: flat(100), arm: { upper: 166, fore: -62 } },
    { hip: [110, STAND - 1.5], lean: 14, leg: flat(122), leg2: flat(100), arm: { upper: 166, fore: -196 } }),
  'cable-curl': curl(),
  'rope-hammer-curl': curl(),
  'db-curl': curl({ cable: false }),
  'db-hammer-curl': curl({ cable: false }),

  /* Shoulders */
  'cable-lateral-raise': lateralRaise({ cable: true }),
  'db-lateral-raise': lateralRaise(),

  /* Legs */
  'back-squat': squat(),
  'smith-squat': squat({ smith: true }),
  'romanian-deadlift': hinge(),
  'db-romanian-deadlift': hinge({ dumbbell: true }),
  'smith-split-squat': splitSquat(),
  'db-split-squat': splitSquat({ dumbbell: true }),
  'smith-reverse-lunge': reverseLunge(),
  'db-reverse-lunge': reverseLunge({ dumbbell: true }),
  'smith-calf-raise': side(
    [{ type: 'rail', x: 110 }, { type: 'block', from: 116, to: 132, top: 5 }],
    [{ type: 'bar', at: 'bar' }],
    onBack({ hip: [110, 58.6], lean: 2, leg: { foot: [113, 6.6], toe: 100 } }, [110, 89.4]),
    onBack({ hip: [110, 67], lean: 2, leg: { foot: [113.6, 15.4], toe: 54 } }, [110, 97.8])),
  'leg-press': side(
    [{ type: 'mat', from: 58, to: 132 }, { type: 'rail', x: 124 }],
    [{ type: 'plate', at: 'foot' }],
    { hip: [112, 6.4], lean: -90, head: 7, leg: { foot: [118, 38], toe: 90, bend: 1 }, arm: { upper: 90, fore: 90 } },
    { hip: [112, 6.4], lean: -90, head: 7, leg: { foot: [118, 56], toe: 90, bend: 1 }, arm: { upper: 90, fore: 90 } }),

  /* Glutes */
  'smith-hip-thrust': hipThrust({ smith: true }),
  'barbell-hip-thrust': hipThrust(),
  'cable-pull-through': side(
    [{ type: 'post', x: 50, top: 30, pulley: [56, 9] }],
    [{ type: 'cable', from: [56, 9], at: 'hand' }],
    straight({ hip: [106, 52], lean: 52, leg: flat(118) }, -43),
    straight({ hip: [116, STAND], lean: 2, leg: flat(118) }, -4)),
  'single-leg-glute-bridge': side(
    [{ type: 'mat', from: 52, to: 150 }],
    [],
    { hip: [112, 9], lean: -94, head: 16, leg: flat(134), leg2: { thigh: 152, shin: 78, toe: 150 }, arm: { upper: 88, fore: 90 } },
    { hip: [110, 27], lean: -126, head: 42, leg: flat(134), leg2: { thigh: 128, shin: 60, toe: 130 }, arm: { upper: 76, fore: 90 } }),
  'side-lying-leg-raise': side(
    [{ type: 'mat', from: 50, to: 190 }],
    [],
    { hip: [116, 9.4], lean: -93, head: 10, leg: { thigh: 93, shin: 93, toe: 20, short: true }, leg2: { thigh: 88, shin: 88, toe: 20, short: true }, arm: { upper: 96, fore: 84 }, arm2: { upper: -92, fore: -88 } },
    { hip: [116, 9.4], lean: -93, head: 10, leg: { thigh: 128, shin: 128, toe: 50, short: true }, leg2: { thigh: 88, shin: 88, toe: 20, short: true }, arm: { upper: 96, fore: 84 }, arm2: { upper: -92, fore: -88 } }),

  /* Core */
  'hanging-knee-raise': side(
    [{ type: 'beam', at: HANG_BAR }],
    [],
    { ...hanging(61.5, 0), leg: { thigh: 3, shin: -2, toe: 70 }, arm: { hand: HANG_BAR, bend: -1 } },
    { ...hanging(62.5, 0), leg: { thigh: 104, shin: -8, toe: 70 }, arm: { hand: HANG_BAR, bend: -1 } }),
  'cable-crunch': side(
    [{ type: 'post', x: 168, top: 138, pulley: [160, 106] }, { type: 'mat', from: 84, to: 132 }],
    [{ type: 'cable', from: [160, 106], at: 'hand' }],
    { hip: [110, 31], lean: 6, curl: 6, leg: { thigh: 14, shin: -90, toe: -100, short: true }, arm: { hand: [122, 74], bend: 1 } },
    { hip: [110, 31], lean: 34, curl: 46, leg: { thigh: 14, shin: -90, toe: -100, short: true }, arm: { hand: [142, 44], bend: 1 } }),
  'pallof-press': {
    view: 'top',
    scene: [],
    hold: [{ type: 'cable', from: [112, 14] }],
    start: { hands: 117 },
    end: { hands: 132 },
  },
};

/* ------------------------------------------------------------------ */
/* What to draw                                                        */
/* ------------------------------------------------------------------ */

export const hasForm = (id) => typeof id === 'string' && Object.hasOwn(FORMS, id);

/** The drawing of an exercise, or null. Never something every object has, such as "constructor". */
const formOf = (id) => (hasForm(id) ? FORMS[id] : null);

/** A word under a drawing that is not seen the usual way, or null. A figure seen from above is hard to read without it. */
export const formNote = (id) => (hasForm(id) && FORMS[id].view === 'top' ? 'Seen from above' : null);

function figureAt(form, u, ghost = '') {
  const pose = between(form.start, form.end, u);
  if (form.view === 'front') return frontParts(pose, form, ghost);
  if (form.view === 'top') return topParts(pose, form, ghost);
  const joints = solveSide(pose);
  return [...sideFigure(joints, ghost), ...held(form.hold, joints, pose, ghost)];
}

/** The furthest any shape of a list reaches, in the picture: [left, top, right, bottom]. */
function extentOf(parts) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const take = (x, y, r = 0) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  for (const part of parts) {
    if (part.tag === 'circle') take(part.cx, part.cy, part.r);
    else for (const pair of part.d.slice(1).split('L')) { const [x, y] = pair.split(' ').map(Number); take(x, y, 4); }
  }
  return [x0, y0, x1, y1];
}

const boxes = new Map();

/**
 * The part of the picture an exercise is shown in: [x, y, width, height]. It
 * holds the whole movement with room to spare, keeps the proportions of VIEW,
 * and puts the floor the same way up from the bottom edge in every picture. A
 * figure lying down is shown larger than one standing, but never much larger.
 */
export function formBox(id) {
  if (boxes.has(id)) return boxes.get(id);
  const form = formOf(id);
  if (!form) return null;
  const parts = [...scenery(form.scene, null).filter((p) => !/f-floor|f-rail/.test(p.cls))];
  for (const u of [0, 0.25, 0.5, 0.75, 1]) parts.push(...figureAt(form, u));
  const [x0, y0, x1, y1] = extentOf(parts);
  const pad = 11;
  const ratio = VIEW.width / VIEW.height;
  const bottom = form.view === 'top' ? y1 + pad : FLOOR + pad;
  const width = Math.max(x1 - x0 + pad * 2, (bottom - (y0 - pad)) * ratio, 156);
  const height = width / ratio;
  const top = form.view === 'top' ? (y0 + y1) / 2 - height / 2 : bottom - height;
  const box = [r1((x0 + x1) / 2 - width / 2), r1(top), r1(width), r1(height)];
  boxes.set(id, box);
  return box;
}

const backdrop = (form, id) => (form.view === 'top' ? [dot('f-pulley', form.hold[0].from, 3.2)] : scenery(form.scene, formBox(id)));

/**
 * Everything to draw for an exercise at `u`: 0 where the repetition starts,
 * 1 where it turns round. The list has the same shapes in the same order for
 * every `u`. Null for an exercise that has no drawing.
 */
export function formParts(id, u = 0) {
  const form = formOf(id);
  if (!form) return null;
  return [...backdrop(form, id), ...figureAt(form, Math.min(1, Math.max(0, u)))];
}

/** Both ends of the repetition at once, the far one faint: the picture for a phone that asks for less motion. */
export function formStill(id) {
  const form = formOf(id);
  if (!form) return null;
  return [...backdrop(form, id), ...figureAt(form, 1, ' is-ghost'), ...figureAt(form, 0)];
}

/**
 * How far a limb that was told where to end falls short of it, at `u`. Zero
 * when every hand is on its bar and every foot where it was put.
 */
export function formMiss(id, u) {
  const form = formOf(id);
  if (!form) return 0;
  const pose = between(form.start, form.end, u);
  if (form.view === 'front') return frontParts(pose, form).miss;
  if (form.view === 'top') return topParts(pose, form).miss;
  return solveSide(pose).miss;
}

/** The joints of a side view at `u`, for the tests. */
export function formJoints(id, u) {
  const form = formOf(id);
  if (!form || form.view !== 'side') return null;
  const pose = between(form.start, form.end, u);
  return { ...solveSide(pose), pose };
}

/* ------------------------------------------------------------------ */
/* The pace of one repetition                                          */
/* ------------------------------------------------------------------ */

/** One repetition takes this long, in milliseconds, with a pause at each end. */
export const REP_MS = 3400;

/** How many times the repetition is shown before the drawing rests. */
export const PLAYS = 3;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

/**
 * Where the repetition is at a time on the clock: out to the far end, a short
 * pause, back a little quicker, and a longer pause before the next.
 */
export function motionAt(ms) {
  const t = (((ms % REP_MS) + REP_MS) % REP_MS) / REP_MS;
  if (t < 0.12) return 0;
  if (t < 0.5) return ease((t - 0.12) / 0.38);
  if (t < 0.6) return 1;
  if (t < 0.9) return 1 - ease((t - 0.6) / 0.3);
  return 0;
}
