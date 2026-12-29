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

export const GROUPS = [
  'Chest', 'Back', 'Shoulders', 'Arms', 'Quads', 'Hamstrings and glutes', 'Calves', 'Core',
];

export const EXERCISES = {
  /* ---------------- Upper A ---------------- */
  'bench-press': {
    name: 'Barbell Bench Press', load: 'barbell', group: 'Chest',
    setup: 'Flat bench in the rack, safety bar just below chest height at the bottom.',
    cues: [
      'Pull your shoulder blades back and down, feet flat on the floor.',
      'Lower the bar to mid-chest with your elbows about 45 degrees from your sides.',
      'Press up and slightly back until the bar is over your shoulders.',
    ],
  },
  'seated-cable-row': {
    name: 'Seated Cable Row', load: 'cable', group: 'Back',
    setup: 'Low pulleys, foot plate, straight bar.',
    cues: [
      'Sit tall with your knees slightly bent and your chest up.',
      'Pull the bar to your lower ribs, elbows close to your sides.',
      'Squeeze your shoulder blades together, then let your arms reach forward under control.',
    ],
  },
  'smith-shoulder-press': {
    name: 'Seated Smith Shoulder Press', load: 'smith', group: 'Shoulders',
    setup: 'Bench one notch back from vertical.',
    cues: [
      'Place the bench so the bar travels just in front of your face.',
      'Start with the bar at chin height and your forearms vertical.',
      'Press up without arching your lower back, then lower to chin height under control.',
    ],
  },
  'lat-pulldown': {
    name: 'Lat Pulldown', load: 'cable', group: 'Back',
    setup: 'Lat bar on high pulleys, knee hold fitted.',
    cues: [
      'Grip just wider than your shoulders and lean back slightly.',
      'Pull the bar to your upper chest, driving your elbows down toward your hips.',
      'Let the bar rise under control until your arms are straight.',
    ],
  },
  'triceps-pushdown': {
    name: 'Triceps Rope Pushdown', load: 'cable', group: 'Arms',
    setup: 'High pulley, rope.',
    cues: [
      'Pin your elbows to your sides and lean forward slightly.',
      'Push down until your arms are straight, spreading the rope at the bottom.',
      'Let your hands rise only until your forearms pass parallel. No swinging.',
    ],
  },
  'cable-curl': {
    name: 'Cable Curl', load: 'cable', group: 'Arms',
    setup: 'Low pulley, straight bar.',
    cues: [
      'Stand tall with your elbows at your sides.',
      'Curl the bar to shoulder height without letting your elbows drift forward.',
      'Lower all the way down under control.',
    ],
  },

  /* ---------------- Lower A ---------------- */
  'back-squat': {
    name: 'Barbell Back Squat', load: 'barbell', group: 'Quads', lower: true,
    setup: 'In the rack, safety bar just below the bar\u2019s lowest point.',
    cues: [
      'Bar across your upper back, feet about shoulder width, toes turned out slightly.',
      'Take a breath and brace your midsection before each rep.',
      'Sit down between your hips with your knees tracking over your toes.',
      'Drive up through the whole foot, chest and hips rising together.',
    ],
  },
  'romanian-deadlift': {
    name: 'Barbell Romanian Deadlift', load: 'barbell', group: 'Hamstrings and glutes', lower: true,
    setup: 'Bar taken from J-cups at mid-thigh height.',
    cues: [
      'Soften your knees, then push your hips straight back.',
      'Keep the bar close to your legs and your back flat.',
      'Lower until you feel a strong hamstring stretch, then drive your hips forward to stand.',
    ],
  },
  'smith-split-squat': {
    name: 'Smith Split Squat', load: 'smith', group: 'Quads', lower: true, perSide: true,
    setup: 'Front foot under the bar, rear foot back.',
    cues: [
      'Lower straight down until your rear knee is just above the floor.',
      'Keep your front heel down and push through the front foot.',
      'Finish all the reps on one side, then switch.',
    ],
  },
  'smith-calf-raise': {
    name: 'Smith Calf Raise', load: 'smith', group: 'Calves', lower: true,
    setup: 'Balls of the feet on a plate.',
    cues: [
      'Keep your knees straight but not locked.',
      'Lower your heels for a full stretch and pause for a second.',
      'Rise as high as you can and squeeze at the top.',
    ],
  },
  'hanging-knee-raise': {
    name: 'Hanging Knee Raise', load: 'bodyweight', group: 'Core',
    setup: 'Dip and knee-raise attachment or pull-up bar.',
    harder: 'the same raise with straighter legs',
    cues: [
      'Start from a still position. No swinging.',
      'Curl your knees toward your chest by tilting your pelvis up.',
      'Lower slowly to the start.',
    ],
  },

  /* ---------------- Upper B ---------------- */
  'incline-smith-press': {
    name: 'Incline Smith Press', load: 'smith', group: 'Chest',
    setup: 'Bench at about 30 degrees.',
    cues: [
      'Place the bench so the bar comes down to your upper chest.',
      'Pull your shoulder blades back and down and plant your feet.',
      'Lower under control, then press up without shrugging.',
    ],
  },
  'landmine-row': {
    name: 'Landmine T-Bar Row', load: 'landmine', group: 'Back',
    setup: 'Landmine with T-bar handle, plates on the free end.',
    cues: [
      'Straddle the bar and hinge at the hips with a flat back and your chest up.',
      'Pull the handle to your lower chest, elbows close.',
      'Lower until your arms are straight without rounding your back.',
    ],
  },
  'cable-lateral-raise': {
    name: 'Cable Lateral Raise', load: 'cable', group: 'Shoulders', perSide: true,
    setup: 'Low pulley, one strap handle.',
    cues: [
      'Stand side-on to the pulley with the handle in the far hand.',
      'Raise your arm out to the side to shoulder height, elbow slightly bent.',
      'Lead with the elbow, do not shrug, and lower slowly.',
    ],
  },
  'face-pull': {
    name: 'Face Pull', load: 'cable', group: 'Shoulders',
    setup: 'Rope, pulley at upper-chest height.',
    cues: [
      'Hold the rope with your thumbs toward you and step back until your arms are straight.',
      'Pull toward your eyes with your elbows high and wide.',
      'Pause with your hands beside your ears, then return under control.',
    ],
  },
  'overhead-triceps-extension': {
    name: 'Overhead Rope Triceps Extension', load: 'cable', group: 'Arms',
    setup: 'Low pulley, rope, facing away.',
    cues: [
      'Face away in a staggered stance, rope behind your head, elbows pointing forward.',
      'Straighten your arms overhead while your upper arms stay still.',
      'Lower behind your head for a full stretch.',
    ],
  },
  'rope-hammer-curl': {
    name: 'Rope Hammer Curl', load: 'cable', group: 'Arms',
    setup: 'Low pulley, rope.',
    cues: [
      'Palms facing each other, elbows at your sides.',
      'Curl until the rope reaches your shoulders.',
      'Lower fully under control.',
    ],
  },

  /* ---------------- Lower B ---------------- */
  'smith-squat': {
    name: 'Smith Squat', load: 'smith', group: 'Quads', lower: true,
    setup: 'Feet slightly ahead of the bar, safety stops set.',
    cues: [
      'Bar across your upper back, feet shoulder width and a little in front of the bar.',
      'Brace, then sit straight down as far as is comfortable.',
      'Drive up through the whole foot without snapping your knees straight.',
    ],
  },
  'smith-hip-thrust': {
    name: 'Smith Hip Thrust', load: 'smith', group: 'Hamstrings and glutes', lower: true,
    setup: 'Upper back on the bench, barbell pad on the bar.',
    cues: [
      'Bench edge just below your shoulder blades, feet flat so your shins are vertical at the top.',
      'Tuck your chin and drive through your heels until your hips are level with your knees.',
      'Squeeze for a second at the top, then lower under control.',
    ],
  },
  'cable-pull-through': {
    name: 'Cable Pull-Through', load: 'cable', group: 'Hamstrings and glutes', lower: true,
    setup: 'Low pulley, rope, facing away.',
    cues: [
      'Face away with the rope between your legs and walk forward to lift the stack.',
      'Push your hips back with soft knees and a flat back.',
      'Drive your hips forward to stand tall. Your arms stay straight and only hold the rope.',
    ],
  },
  'cable-crunch': {
    name: 'Cable Crunch', load: 'cable', group: 'Core',
    setup: 'High pulley, rope, kneeling.',
    cues: [
      'Kneel facing the pulley with the rope held beside your head.',
      'Curl your ribs toward your hips, rounding your back.',
      'Keep your hips still. Do not sit back. Return slowly.',
    ],
  },

  /* ---------------- Alternates ---------------- */
  'smith-bench-press': {
    name: 'Smith Bench Press', load: 'smith', group: 'Chest',
    setup: 'Flat bench centred under the Smith bar, safety stops just below chest height.',
    cues: [
      'Place the bench so the bar comes down to mid-chest.',
      'Pull your shoulder blades back and down, feet flat.',
      'Lower under control, press up, and re-hook the bar after the last rep.',
    ],
  },
  'db-shoulder-press': {
    name: 'Seated Dumbbell Shoulder Press', load: 'dumbbell', group: 'Shoulders',
    setup: 'Bench one notch back from vertical.',
    cues: [
      'Start with the dumbbells at shoulder height and your forearms vertical.',
      'Press up until your arms are straight without arching your lower back.',
      'Lower to shoulder height under control.',
    ],
  },
  'pull-up': {
    name: 'Pull-Up', load: 'bodyweight', group: 'Back',
    setup: 'Multi-grip pull-up bar.',
    harder: 'a slower lowering phase, then added weight',
    cues: [
      'Start from a full hang with your shoulders set down.',
      'Pull your chest toward the bar, driving your elbows down.',
      'Lower all the way under control. No kipping.',
    ],
  },
  'db-curl': {
    name: 'Dumbbell Curl', load: 'dumbbell', group: 'Arms',
    setup: 'Standing, a dumbbell in each hand.',
    cues: [
      'Elbows at your sides, palms forward.',
      'Curl without swinging your body.',
      'Lower fully under control.',
    ],
  },
  'db-romanian-deadlift': {
    name: 'Dumbbell Romanian Deadlift', load: 'dumbbell', group: 'Hamstrings and glutes', lower: true,
    setup: 'Standing, a dumbbell in each hand in front of your thighs.',
    cues: [
      'Soften your knees, then push your hips straight back.',
      'Keep the dumbbells close to your legs and your back flat.',
      'Lower to a strong hamstring stretch, then drive your hips forward.',
    ],
  },
  'db-split-squat': {
    name: 'Dumbbell Split Squat', load: 'dumbbell', group: 'Quads', lower: true, perSide: true,
    setup: 'A dumbbell in each hand, one foot forward and one back.',
    cues: [
      'Lower straight down until your rear knee is just above the floor.',
      'Keep your front heel down and your torso tall.',
      'Finish all the reps on one side, then switch.',
    ],
  },
  'incline-db-press': {
    name: 'Incline Dumbbell Press', load: 'dumbbell', group: 'Chest',
    setup: 'Bench at about 30 degrees.',
    cues: [
      'Start with the dumbbells above your upper chest, shoulder blades back and down.',
      'Lower until the dumbbells are level with your chest, elbows about 45 degrees out.',
      'Press up and slightly in without clashing the dumbbells.',
    ],
  },
  'bent-over-row': {
    name: 'Barbell Bent-Over Row', load: 'barbell', group: 'Back',
    setup: 'Bar taken from J-cups at mid-thigh height.',
    cues: [
      'Hinge to about 45 degrees with a flat back and soft knees.',
      'Pull the bar to your lower ribs, elbows close.',
      'Lower under control without standing up between reps.',
    ],
  },
  'db-lateral-raise': {
    name: 'Dumbbell Lateral Raise', load: 'dumbbell', group: 'Shoulders',
    setup: 'Standing, a dumbbell in each hand.',
    cues: [
      'Raise both arms out to the sides to shoulder height, elbows slightly bent.',
      'Lead with your elbows. Do not shrug or swing.',
      'Lower slowly.',
    ],
  },
  'db-hammer-curl': {
    name: 'Dumbbell Hammer Curl', load: 'dumbbell', group: 'Arms',
    setup: 'Standing, palms facing each other.',
    cues: [
      'Elbows at your sides, thumbs up.',
      'Curl to shoulder height without swinging.',
      'Lower fully under control.',
    ],
  },
  'leg-press': {
    name: 'Leg Press', load: 'smith', group: 'Quads', lower: true,
    setup: 'Quick-release leg press attachment, set up as the manufacturer instructs.',
    cues: [
      'Set the safety stops before you get into position.',
      'Feet shoulder width on the plate, hips and lower back flat on the pad.',
      'Lower until your knees are at about 90 degrees, then press without locking your knees.',
    ],
  },
  'barbell-hip-thrust': {
    name: 'Barbell Hip Thrust', load: 'barbell', group: 'Hamstrings and glutes', lower: true,
    setup: 'Upper back on the bench, barbell pad on the bar, bar rolled over your hips.',
    cues: [
      'Bench edge just below your shoulder blades, feet flat so your shins are vertical at the top.',
      'Tuck your chin and drive through your heels until your hips are level with your knees.',
      'Squeeze for a second at the top, then lower under control.',
    ],
  },

  /* ---------------- Focus ---------------- */
  'side-lying-leg-raise': {
    name: 'Side-Lying Leg Raise', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, perSide: true,
    setup: 'On your side on a mat, legs straight and stacked, head resting on your lower arm.',
    harder: 'the same raise with a two-second pause at the top',
    cues: [
      'Keep your hips stacked and your top leg a little behind you, toes pointing forward.',
      'Raise the top leg until you feel the side of your hip working. Do not roll back.',
      'Lower slowly. Finish all the reps on one side, then switch.',
    ],
  },
  'single-leg-glute-bridge': {
    name: 'Single-Leg Glute Bridge', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, perSide: true,
    setup: 'On your back on a mat, one foot flat and close to your hips, the other knee held up.',
    harder: 'the same bridge with your upper back on the bench',
    cues: [
      'Flatten your lower back, then drive through the heel of the planted foot.',
      'Lift until your hips are in line with your knee and shoulders, and keep them level.',
      'Squeeze for a second at the top, lower under control, and finish one side before switching.',
    ],
  },
  'smith-reverse-lunge': {
    name: 'Smith Reverse Lunge', load: 'smith', group: 'Quads', lower: true, perSide: true,
    setup: 'Bar across your upper back, both feet under the bar, safety stops set.',
    cues: [
      'Step one foot straight back and lower until that knee is just above the floor.',
      'Lean your chest forward a little and keep the front heel down.',
      'Push through the front foot to stand. Finish all the reps on one side, then switch.',
    ],
  },
  'db-reverse-lunge': {
    name: 'Dumbbell Reverse Lunge', load: 'dumbbell', group: 'Quads', lower: true, perSide: true,
    setup: 'Standing, a dumbbell in each hand at your sides.',
    cues: [
      'Step one foot straight back and lower until that knee is just above the floor.',
      'Lean your chest forward a little and keep the front heel down.',
      'Push through the front foot to stand. Finish all the reps on one side, then switch.',
    ],
  },
  'pallof-press': {
    name: 'Pallof Press', load: 'cable', group: 'Core', perSide: true,
    setup: 'Pulley at chest height, one strap handle, standing side-on to it.',
    cues: [
      'Hold the handle at your chest in both hands and step out until the cable is tight.',
      'Press your hands straight out in front of you. Do not let your body turn toward the pulley.',
      'Pause for a second with your arms straight, then bring your hands back to your chest.',
    ],
  },
};

for (const [id, ex] of Object.entries(EXERCISES)) {
  ex.id = id;
  ex.lower = Boolean(ex.lower);
  ex.perSide = Boolean(ex.perSide);
}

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

export const LOAD_LABEL = {
  barbell: 'Barbell', smith: 'Smith machine', landmine: 'Landmine', cable: 'Cable', dumbbell: 'Dumbbells', bodyweight: 'Bodyweight',
};
