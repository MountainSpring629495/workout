/**
 * The exercise library. Pure data.
 *
 * Every exercise the app knows: the lifts of the two built-in programs, their
 * alternates, and the rest of what can be done well on this rack, for a
 * program the owner builds. Each one can be loaded and progressed by the
 * engine, has a drawing (form.js), and says why it is here: what a published
 * study found, or plainly that none has measured it. The technique cues are
 * drafts for the owner to review.
 *
 * load: barbell | smith | landmine | cable | dumbbell | bodyweight
 * lower: a lower-body lift (affects the minimum increase for barbell and Smith lifts)
 * perSide: reps are done on each side and logged once
 * one: a dumbbell lift done with a single dumbbell, so its weight is not "each"
 * plan: what a program starts it at: [sets, fewest reps, most reps, rest in seconds]
 * why: one or two sentences on why it earns its place
 * src: the sources behind `why`, by their ids in SOURCES (none where no study is cited)
 */

export const GROUPS = [
  'Chest', 'Back', 'Shoulders', 'Arms', 'Quads', 'Hamstrings and glutes', 'Calves', 'Core',
];

export const LOAD_LABEL = {
  barbell: 'Barbell', smith: 'Smith machine', landmine: 'Landmine', cable: 'Cable', dumbbell: 'Dumbbells', bodyweight: 'Bodyweight',
};

/**
 * Where the evidence comes from, as it is named in the app. The app works with
 * no signal and asks no other site for anything, so there are no links here:
 * they are in LIBRARY.md, written from tools/sources.mjs.
 */
export const SOURCES = {
  'ace-abs': 'American Council on Exercise abdominal study, San Diego State University, 2001',
  'ace-back': 'American Council on Exercise back study, University of Wisconsin\u2013La Crosse, 2018',
  'ace-biceps': 'American Council on Exercise biceps study, University of Wisconsin\u2013La Crosse, 2014',
  'ace-chest': 'American Council on Exercise chest study, University of Wisconsin\u2013La Crosse, 2012',
  'ace-glutes': 'American Council on Exercise glute study, University of Wisconsin\u2013La Crosse, 2006',
  'ace-hamstrings': 'American Council on Exercise hamstring study, University of Wisconsin\u2013La Crosse, 2018',
  'ace-shoulders': 'American Council on Exercise shoulder study, University of Wisconsin\u2013La Crosse, 2014',
  'ace-triceps': 'American Council on Exercise triceps study, University of Wisconsin\u2013La Crosse, 2011',
  'boren-2011': 'Boren and others, International Journal of Sports Physical Therapy, 2011',
  'calatayud-2015': 'Calatayud and others, Journal of Strength and Conditioning Research, 2015',
  'coratella-2020': 'Coratella and others, International Journal of Environmental Research and Public Health, 2020',
  'ekstrom-2007': 'Ekstrom, Donatelli and Carp, Journal of Orthopaedic & Sports Physical Therapy, 2007',
  'escamilla-2010': 'Escamilla and others, Journal of Orthopaedic & Sports Physical Therapy, 2010',
  'fenwick-2009': 'Fenwick, Brown and McGill, Journal of Strength and Conditioning Research, 2009',
  'gullett-2009': 'Gullett and others, Journal of Strength and Conditioning Research, 2009',
  'haroy-2019': 'Har\u00f8y and others, British Journal of Sports Medicine, 2019',
  'incline-preacher-2025': 'Randomised trial of preacher and incline curls, International Journal of Sports Medicine, 2025',
  'kikuchi-2017': 'Kikuchi and Nakazato, Journal of Exercise Science & Fitness, 2017',
  'kinoshita-2023': 'Kinoshita and others, Frontiers in Physiology, 2023',
  'krause-neto-2020': 'Krause Neto and others, Journal of Sports Science and Medicine, 2020',
  'kubo-2019': 'Kubo, Ikebukuro and Yata, European Journal of Applied Physiology, 2019',
  'lauver-2016': 'Lauver, Cayot and Scheuermann, European Journal of Sport Science, 2016',
  'lehman-2004': 'Lehman and others, Dynamic Medicine, 2004',
  'maeo-2022': 'Maeo and others, European Journal of Sport Science, 2022',
  'mcgill-2009': 'McGill and Karpowicz, Archives of Physical Medicine and Rehabilitation, 2009',
  'plotkin-2023': 'Plotkin and others, Frontiers in Physiology, 2023',
  'reinold-2004': 'Reinold and others, Journal of Orthopaedic & Sports Physical Therapy, 2004',
  'rodriguez-ridao-2020': 'Rodr\u00edguez-Ridao and others, International Journal of Environmental Research and Public Health, 2020',
  'saeterbakken-2011': 'Saeterbakken, van den Tillaar and Fimland, Journal of Sports Sciences, 2011',
  'saeterbakken-2013': 'Saeterbakken and Fimland, Journal of Strength and Conditioning Research, 2013',
  'saeterbakken-2015': 'Saeterbakken and others, International Journal of Sports Medicine, 2015',
  'signorile-2002': 'Signorile, Zink and Szwed, Journal of Strength and Conditioning Research, 2002',
  'speirs-2016': 'Speirs and others, Journal of Strength and Conditioning Research, 2016',
  'van-dyk-2019': 'van Dyk, Behan and Whiteley, British Journal of Sports Medicine, 2019',
  'vispute-2011': 'Vispute and others, Journal of Strength and Conditioning Research, 2011',
  'youdas-2010': 'Youdas and others, Journal of Strength and Conditioning Research, 2010',
  'zebis-2013': 'Zebis and others, British Journal of Sports Medicine, 2013',
};

export const EXERCISES = {
  /* ------------------------------------------------------------------ */
  /* Chest                                                               */
  /* ------------------------------------------------------------------ */
  'bench-press': {
    name: 'Barbell Bench Press', load: 'barbell', group: 'Chest', plan: [3, 8, 12, 150],
    setup: 'Flat bench in the rack, safety bar just below chest height at the bottom.',
    cues: [
      'Pull your shoulder blades back and down, feet flat on the floor.',
      'Lower the bar to mid-chest with your elbows about 45 degrees from your sides.',
      'Press up and slightly back until the bar is over your shoulders.',
    ],
    why: 'Produced the most chest activity of the exercises in the American Council on Exercise\u2019s comparison.',
    src: ['ace-chest'],
  },
  'smith-bench-press': {
    name: 'Smith Bench Press', load: 'smith', group: 'Chest', plan: [3, 8, 12, 150],
    setup: 'Flat bench centred under the Smith bar, safety stops just below chest height.',
    cues: [
      'Place the bench so the bar comes down to mid-chest.',
      'Pull your shoulder blades back and down, feet flat.',
      'Lower under control, press up, and re-hook the bar after the last rep.',
    ],
    why: 'Worked the chest and the front of the shoulder as hard as the barbell and dumbbell presses it was compared with, on a fixed path.',
    src: ['saeterbakken-2011'],
  },
  'db-bench-press': {
    name: 'Dumbbell Bench Press', load: 'dumbbell', group: 'Chest', plan: [3, 8, 12, 120],
    setup: 'Flat bench, a dumbbell in each hand, resting on your thighs before you lie back.',
    cues: [
      'Lie back and bring the dumbbells to the sides of your chest, shoulder blades back and down.',
      'Press up and slightly in until your arms are straight, without clashing the dumbbells.',
      'Lower until the dumbbells are level with your chest, elbows about 45 degrees from your sides.',
    ],
    why: 'Worked the chest and the front of the shoulder as hard as the barbell and Smith presses, with less help from the triceps.',
    src: ['saeterbakken-2011'],
  },
  'incline-smith-press': {
    name: 'Incline Smith Press', load: 'smith', group: 'Chest', plan: [3, 8, 12, 150],
    setup: 'Bench at about 30 degrees.',
    cues: [
      'Place the bench so the bar comes down to your upper chest.',
      'Pull your shoulder blades back and down and plant your feet.',
      'Lower under control, then press up without shrugging.',
    ],
    why: 'An incline of about 30 degrees moved work toward the upper chest; steeper than 45 degrees the shoulders took over.',
    src: ['rodriguez-ridao-2020', 'lauver-2016'],
  },
  'incline-bench-press': {
    name: 'Barbell Incline Bench Press', load: 'barbell', group: 'Chest', plan: [3, 8, 12, 150],
    setup: 'Bench at about 30 degrees in the rack, safety bars just below chest height at the bottom.',
    cues: [
      'Pull your shoulder blades back and down and plant your feet.',
      'Lower the bar to your upper chest with your forearms upright.',
      'Press up until the bar is over your shoulders, without shrugging.',
    ],
    why: 'An incline of about 30 degrees moved work toward the upper chest; steeper than 45 degrees the shoulders took over.',
    src: ['rodriguez-ridao-2020', 'lauver-2016'],
  },
  'incline-db-press': {
    name: 'Incline Dumbbell Press', load: 'dumbbell', group: 'Chest', plan: [3, 8, 12, 120],
    setup: 'Bench at about 30 degrees.',
    cues: [
      'Start with the dumbbells above your upper chest, shoulder blades back and down.',
      'Lower until the dumbbells are level with your chest, elbows about 45 degrees out.',
      'Press up and slightly in without clashing the dumbbells.',
    ],
    why: 'An incline of about 30 degrees moved work toward the upper chest; steeper than 45 degrees the shoulders took over.',
    src: ['rodriguez-ridao-2020', 'lauver-2016'],
  },
  'cable-fly': {
    name: 'Cable Fly', load: 'cable', group: 'Chest', plan: [2, 10, 15, 75],
    setup: 'Both pulleys just above shoulder height, a strap handle on each, standing between them.',
    cues: [
      'Step forward into a staggered stance and lean your chest forward a little.',
      'With a slight bend in your elbows, bring your hands together in front of your chest in a wide arc.',
      'Let your arms open under control until you feel a stretch across your chest.',
    ],
    why: 'As the bent-forward cable crossover, it reached 93% of the chest activity of the barbell bench press.',
    src: ['ace-chest'],
  },
  'push-up': {
    name: 'Push-Up', load: 'bodyweight', group: 'Chest', plan: [3, 8, 20, 90],
    setup: 'Hands on the floor a little wider than your shoulders, body straight from head to heels.',
    harder: 'feet on the bench, then a slower lowering phase',
    cues: [
      'Brace your midsection and squeeze your glutes so your hips do not sag.',
      'Lower your chest to just above the floor, elbows about 45 degrees from your sides.',
      'Push the floor away until your arms are straight.',
    ],
    why: 'In an eight-week trial, push-ups built as much chest and triceps muscle as bench pressing at a matching load.',
    src: ['kikuchi-2017', 'calatayud-2015'],
  },
  dip: {
    name: 'Dip', load: 'bodyweight', group: 'Chest', plan: [3, 6, 12, 120],
    setup: 'Dip attachment fitted to the rack, hands on the handles, arms straight.',
    harder: 'a slower lowering phase, then added weight',
    cues: [
      'Lean your chest forward a little and keep your shoulders down, away from your ears.',
      'Lower until your upper arms are about level with the floor. No deeper.',
      'Push back up until your arms are straight.',
    ],
    why: 'A bodyweight press for the chest and triceps. For the triceps it was one of the three best of eight exercises compared, at 87% of the leader.',
    src: ['ace-triceps'],
  },

  /* ------------------------------------------------------------------ */
  /* Back                                                                */
  /* ------------------------------------------------------------------ */
  'lat-pulldown': {
    name: 'Lat Pulldown', load: 'cable', group: 'Back', plan: [3, 8, 12, 120],
    setup: 'Lat bar on high pulleys, knee hold fitted.',
    cues: [
      'Grip just wider than your shoulders and lean back slightly.',
      'Pull the bar to your upper chest, driving your elbows down toward your hips.',
      'Let the bar rise under control until your arms are straight.',
    ],
    why: 'Trains the lats through the movement of a pull-up at a weight you choose. Pulling to the front with a wide overhand grip worked them hardest in a comparison of hand positions.',
    src: ['signorile-2002', 'lehman-2004'],
  },
  'pull-up': {
    name: 'Pull-Up', load: 'bodyweight', group: 'Back', plan: [3, 5, 10, 120],
    setup: 'Multi-grip pull-up bar.',
    harder: 'a slower lowering phase, then added weight',
    cues: [
      'Start from a full hang with your shoulders set down.',
      'Pull your chest toward the bar, driving your elbows down.',
      'Lower all the way under control. No kipping.',
    ],
    why: 'With the chin-up, the best exercise for the lats in the American Council on Exercise\u2019s back study.',
    src: ['ace-back', 'youdas-2010'],
  },
  'chin-up': {
    name: 'Chin-Up', load: 'bodyweight', group: 'Back', plan: [3, 5, 10, 120],
    setup: 'Pull-up bar, palms facing you, hands shoulder width apart.',
    harder: 'a slower lowering phase, then added weight',
    cues: [
      'Start from a full hang with your shoulders set down.',
      'Pull until your chin is over the bar, driving your elbows down to your sides.',
      'Lower all the way under control. No kipping.',
    ],
    why: 'With the pull-up, the best exercise for the lats in the American Council on Exercise\u2019s back study. The underhand grip adds work for the biceps.',
    src: ['ace-back', 'youdas-2010'],
  },
  'seated-cable-row': {
    name: 'Seated Cable Row', load: 'cable', group: 'Back', plan: [3, 8, 12, 120],
    setup: 'Low pulleys, foot plate, straight bar.',
    cues: [
      'Sit tall with your knees slightly bent and your chest up.',
      'Pull the bar to your lower ribs, elbows close to your sides.',
      'Squeeze your shoulder blades together, then let your arms reach forward under control.',
    ],
    why: 'A row with the trunk upright. In a comparison of pulldowns and rows, changes of grip and angle made only small differences to what the back muscles did.',
    src: ['lehman-2004'],
  },
  'bent-over-row': {
    name: 'Barbell Bent-Over Row', load: 'barbell', group: 'Back', plan: [3, 8, 12, 120],
    setup: 'Bar taken from J-cups at mid-thigh height.',
    cues: [
      'Hinge to about 45 degrees with a flat back and soft knees.',
      'Pull the bar to your lower ribs, elbows close.',
      'Lower under control without standing up between reps.',
    ],
    why: 'The best all-round back exercise in the American Council on Exercise\u2019s study. It also put the largest load on the spine of the three rows measured in McGill\u2019s laboratory, so the back stays flat.',
    src: ['ace-back', 'fenwick-2009'],
  },
  'landmine-row': {
    name: 'Landmine T-Bar Row', load: 'landmine', group: 'Back', plan: [3, 8, 12, 120],
    setup: 'Landmine with T-bar handle, plates on the free end.',
    cues: [
      'Straddle the bar and hinge at the hips with a flat back and your chest up.',
      'Pull the handle to your lower chest, elbows close.',
      'Lower until your arms are straight without rounding your back.',
    ],
    why: 'A bent-over row with one end of the bar anchored. The bent-over row was the best all-round back exercise in the American Council on Exercise\u2019s study.',
    src: ['ace-back'],
  },
  'inverted-row': {
    name: 'Inverted Row', load: 'bodyweight', group: 'Back', plan: [3, 8, 15, 90],
    setup: 'Smith bar locked at about waist height. Lie under it and hold it with a grip just wider than your shoulders.',
    harder: 'feet on the bench',
    cues: [
      'Heels on the floor, body straight from head to heels, arms straight.',
      'Pull your chest to the bar, squeezing your shoulder blades together.',
      'Lower until your arms are straight without letting your hips sag.',
    ],
    why: 'Gave the highest activity in the lats and upper back, with the lowest load on the spine, of the three rows measured in McGill\u2019s laboratory.',
    src: ['fenwick-2009'],
  },
  'one-arm-db-row': {
    name: 'One-Arm Dumbbell Row', load: 'dumbbell', group: 'Back', perSide: true, one: true, plan: [3, 8, 12, 90],
    setup: 'One hand on the bench, feet apart, back flat and close to level, one dumbbell hanging from the other hand.',
    cues: [
      'Pull the dumbbell to your hip, elbow close to your side.',
      'Keep your shoulders level. Do not twist to lift the weight.',
      'Lower until your arm is straight. Finish all the reps on one side, then switch.',
    ],
    why: 'A row that spares the lower back: in rows done one side at a time its muscles worked noticeably less than in two-handed rows.',
    src: ['saeterbakken-2015'],
  },
  'single-arm-cable-row': {
    name: 'Single-Arm Cable Row', load: 'cable', group: 'Back', perSide: true, plan: [3, 10, 15, 75],
    setup: 'Pulley at chest height, one strap handle, standing a step back in a staggered stance.',
    cues: [
      'Stand tall with your arm straight and your shoulders square to the pulley.',
      'Pull the handle to your lower ribs, elbow close to your side.',
      'Do not let your body turn. Return under control and finish one side before switching.',
    ],
    why: 'In McGill\u2019s comparison of rows, the one-armed cable row was the one that made the trunk work to resist twisting.',
    src: ['fenwick-2009'],
  },
  'incline-db-row': {
    name: 'Chest-Supported Dumbbell Row', load: 'dumbbell', group: 'Back', plan: [3, 8, 12, 90],
    setup: 'Bench at about 45 degrees. Lie face down on it with a dumbbell in each hand, feet on the floor behind you.',
    cues: [
      'Keep your chest on the pad and your neck long.',
      'Pull the dumbbells up and out until your elbows are level with your back.',
      'Lower until your arms are straight. No swinging.',
    ],
    why: 'As the 45-degree incline row, it was among the best exercises for both the middle and the rear of the shoulder, and the bench takes the load off the lower back.',
    src: ['ace-shoulders'],
  },

  /* ------------------------------------------------------------------ */
  /* Shoulders                                                           */
  /* ------------------------------------------------------------------ */
  'smith-shoulder-press': {
    name: 'Seated Smith Shoulder Press', load: 'smith', group: 'Shoulders', plan: [3, 8, 12, 120],
    setup: 'Bench one notch back from vertical.',
    cues: [
      'Place the bench so the bar travels just in front of your face.',
      'Start with the bar at chin height and your forearms vertical.',
      'Press up without arching your lower back, then lower to chin height under control.',
    ],
    why: 'The shoulder press on a fixed path. Pressing overhead worked the front of the shoulder harder than any other exercise in the American Council on Exercise\u2019s study.',
    src: ['ace-shoulders'],
  },
  'db-shoulder-press': {
    name: 'Seated Dumbbell Shoulder Press', load: 'dumbbell', group: 'Shoulders', plan: [3, 8, 12, 120],
    setup: 'Bench one notch back from vertical.',
    cues: [
      'Start with the dumbbells at shoulder height and your forearms vertical.',
      'Press up until your arms are straight without arching your lower back.',
      'Lower to shoulder height under control.',
    ],
    why: 'Produced more activity in the front of the shoulder than any other of the ten exercises in the American Council on Exercise\u2019s study.',
    src: ['ace-shoulders'],
  },
  'overhead-press': {
    name: 'Barbell Overhead Press', load: 'barbell', group: 'Shoulders', plan: [3, 6, 10, 150],
    setup: 'Bar in the J-cups at upper-chest height, taken out with a grip just wider than your shoulders.',
    cues: [
      'Stand tall with your glutes and midsection tight, the bar resting at your collarbones.',
      'Press straight up, moving your head back just enough for the bar to pass.',
      'Finish with the bar over the middle of your feet and your arms straight, then lower to your collarbones.',
    ],
    why: 'The least supported press. In a comparison of seated and standing presses, the work of the shoulder muscles rose as the support fell away.',
    src: ['saeterbakken-2013'],
  },
  'cable-lateral-raise': {
    name: 'Cable Lateral Raise', load: 'cable', group: 'Shoulders', perSide: true, plan: [2, 12, 15, 60],
    setup: 'Low pulley, one strap handle.',
    cues: [
      'Stand side-on to the pulley with the handle in the far hand.',
      'Raise your arm out to the side to shoulder height, elbow slightly bent.',
      'Lead with the elbow, do not shrug, and lower slowly.',
    ],
    why: 'The lateral raise was one of the two best exercises for the middle of the shoulder in the American Council on Exercise\u2019s study. A cable keeps it loaded at the bottom, where a dumbbell is not.',
    src: ['ace-shoulders', 'coratella-2020'],
  },
  'db-lateral-raise': {
    name: 'Dumbbell Lateral Raise', load: 'dumbbell', group: 'Shoulders', plan: [2, 12, 15, 60],
    setup: 'Standing, a dumbbell in each hand.',
    cues: [
      'Raise both arms out to the sides to shoulder height, elbows slightly bent.',
      'Lead with your elbows. Do not shrug or swing.',
      'Lower slowly.',
    ],
    why: 'One of the two best exercises for the middle of the shoulder in the American Council on Exercise\u2019s study.',
    src: ['ace-shoulders', 'coratella-2020'],
  },
  'face-pull': {
    name: 'Face Pull', load: 'cable', group: 'Shoulders', plan: [2, 12, 15, 60],
    setup: 'Rope, pulley at upper-chest height.',
    cues: [
      'Hold the rope with your thumbs toward you and step back until your arms are straight.',
      'Pull toward your eyes with your elbows high and wide.',
      'Pause with your hands beside your ears, then return under control.',
    ],
    why: 'Pulls the arms back and turns them out in one movement: the two actions with the best evidence for the rear of the shoulder and the rotator cuff. No study has measured the face pull itself.',
    src: ['ace-shoulders', 'reinold-2004'],
  },
  'cable-reverse-fly': {
    name: 'Cable Reverse Fly', load: 'cable', group: 'Shoulders', plan: [2, 12, 15, 60],
    setup: 'Both pulleys at shoulder height, a strap handle on each. Take the left handle in your right hand and the right in your left.',
    cues: [
      'Stand tall between the pulleys with your arms out in front and the cables crossed.',
      'With a slight bend in your elbows, sweep your arms out and back until they are in line with your shoulders.',
      'Return slowly. Do not shrug or lean back.',
    ],
    why: 'The movement of the rear lateral raise, which led the American Council on Exercise\u2019s comparison for the rear of the shoulder, with a cable keeping it loaded through the whole arc.',
    src: ['ace-shoulders'],
  },
  'side-lying-external-rotation': {
    name: 'Side-Lying External Rotation', load: 'dumbbell', group: 'Shoulders', perSide: true, one: true, plan: [2, 12, 15, 60],
    setup: 'On your side on a mat, one light dumbbell in your top hand, a folded towel between that elbow and your side.',
    cues: [
      'Bend the top elbow to 90 degrees and keep it against the towel.',
      'Turn your forearm up toward the ceiling as far as it goes without your elbow leaving your side.',
      'Lower slowly. Use a light weight: these are small muscles.',
    ],
    why: 'Reported as the most effective of seven exercises for the infraspinatus and teres minor, two muscles of the rotator cuff.',
    src: ['reinold-2004'],
  },

  /* ------------------------------------------------------------------ */
  /* Arms                                                                */
  /* ------------------------------------------------------------------ */
  'triceps-pushdown': {
    name: 'Triceps Rope Pushdown', load: 'cable', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'High pulley, rope.',
    cues: [
      'Pin your elbows to your sides and lean forward slightly.',
      'Push down until your arms are straight, spreading the rope at the bottom.',
      'Let your hands rise only until your forearms pass parallel. No swinging.',
    ],
    why: 'One of the eight triceps exercises the American Council on Exercise compared, and one that can be loaded in small steps.',
    src: ['ace-triceps'],
  },
  'overhead-triceps-extension': {
    name: 'Overhead Rope Triceps Extension', load: 'cable', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Low pulley, rope, facing away.',
    cues: [
      'Face away in a staggered stance, rope behind your head, elbows pointing forward.',
      'Straighten your arms overhead while your upper arms stay still.',
      'Lower behind your head for a full stretch.',
    ],
    why: 'Over twelve weeks, extensions done overhead grew the triceps more than the same exercise with the arms at the sides, above all its long head.',
    src: ['maeo-2022'],
  },
  'lying-triceps-extension': {
    name: 'Lying Dumbbell Triceps Extension', load: 'dumbbell', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Flat bench, a dumbbell in each hand, arms straight up over your shoulders, palms facing each other.',
    cues: [
      'Tilt your upper arms back a little toward your head and keep them there.',
      'Bend only at the elbows, lowering the dumbbells beside your head.',
      'Straighten your arms without letting your elbows flare out.',
    ],
    why: 'The lying extension was one of the eight triceps exercises the American Council on Exercise compared. With the upper arms tilted back it works the triceps at a longer length.',
    src: ['ace-triceps', 'maeo-2022'],
  },
  'close-grip-bench-press': {
    name: 'Close-Grip Bench Press', load: 'barbell', group: 'Arms', plan: [3, 8, 12, 120],
    setup: 'Flat bench in the rack, hands shoulder width apart, safety bars just below chest height.',
    cues: [
      'Shoulder blades back and down, feet flat.',
      'Lower the bar to your lower chest with your elbows close to your sides.',
      'Press up until your arms are straight.',
    ],
    why: 'One of the eight triceps exercises the American Council on Exercise compared, and the one that can be loaded heaviest.',
    src: ['ace-triceps'],
  },
  'diamond-push-up': {
    name: 'Diamond Push-Up', load: 'bodyweight', group: 'Arms', plan: [3, 6, 15, 90],
    setup: 'Hands on the floor under your chest, thumbs and forefingers touching to make a triangle.',
    harder: 'feet on the bench',
    cues: [
      'Body straight from head to heels, midsection braced.',
      'Lower your chest to your hands, elbows brushing your sides.',
      'Push up until your arms are straight.',
    ],
    why: 'As the triangle push-up, it produced the highest triceps activity of the eight exercises the American Council on Exercise compared.',
    src: ['ace-triceps'],
  },
  'db-kickback': {
    name: 'Dumbbell Kickback', load: 'dumbbell', group: 'Arms', perSide: true, one: true, plan: [2, 10, 15, 60],
    setup: 'One hand on the bench, back flat and close to level, one light dumbbell in the other hand.',
    cues: [
      'Lift your upper arm until it is level with your back and keep it there.',
      'Straighten your arm behind you and pause for a second.',
      'Lower the dumbbell until your forearm points at the floor. No swinging.',
    ],
    why: 'Second only to the triangle push-up among the eight triceps exercises the American Council on Exercise compared, at 87% of its activity.',
    src: ['ace-triceps'],
  },
  'cable-curl': {
    name: 'Cable Curl', load: 'cable', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Low pulley, straight bar.',
    cues: [
      'Stand tall with your elbows at your sides.',
      'Curl the bar to shoulder height without letting your elbows drift forward.',
      'Lower all the way down under control.',
    ],
    why: 'One of the eight biceps exercises the American Council on Exercise compared. The cable keeps the load on through the whole curl.',
    src: ['ace-biceps'],
  },
  'barbell-curl': {
    name: 'Barbell Curl', load: 'barbell', group: 'Arms', plan: [2, 8, 12, 75],
    setup: 'Standing, the bar held at arm\u2019s length with an underhand grip at shoulder width.',
    cues: [
      'Elbows at your sides, chest up.',
      'Curl the bar to shoulder height without swinging or leaning back.',
      'Lower all the way down under control.',
    ],
    why: 'The standard two-handed curl, and one of the eight biceps exercises the American Council on Exercise compared.',
    src: ['ace-biceps'],
  },
  'db-curl': {
    name: 'Dumbbell Curl', load: 'dumbbell', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Standing, a dumbbell in each hand.',
    cues: [
      'Elbows at your sides, palms forward.',
      'Curl without swinging your body.',
      'Lower fully under control.',
    ],
    why: 'The standard curl with a dumbbell in each hand, so each arm does its own share. No study is cited for it.',
    src: [],
  },
  'incline-db-curl': {
    name: 'Incline Dumbbell Curl', load: 'dumbbell', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Bench at about 60 degrees. Sit back with a dumbbell in each hand and let your arms hang straight down.',
    cues: [
      'Keep your shoulders back against the pad and your elbows pointing at the floor.',
      'Curl both dumbbells without letting your elbows swing forward.',
      'Lower all the way to a full stretch.',
    ],
    why: 'Works the biceps from a stretch. In an eight-week trial, incline curls added more thickness to the upper part of the biceps than preacher curls did.',
    src: ['incline-preacher-2025', 'ace-biceps'],
  },
  'concentration-curl': {
    name: 'Concentration Curl', load: 'dumbbell', group: 'Arms', perSide: true, one: true, plan: [2, 10, 15, 60],
    setup: 'Seated on the end of the bench, feet wide, one dumbbell, the back of that upper arm against your inner thigh.',
    cues: [
      'Lean forward and let your arm hang straight down.',
      'Curl the dumbbell toward your shoulder without moving your upper arm.',
      'Lower all the way down. Finish all the reps on one side, then switch.',
    ],
    why: 'Produced the highest biceps activity of the eight exercises the American Council on Exercise compared.',
    src: ['ace-biceps'],
  },
  'rope-hammer-curl': {
    name: 'Rope Hammer Curl', load: 'cable', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Low pulley, rope.',
    cues: [
      'Palms facing each other, elbows at your sides.',
      'Curl until the rope reaches your shoulders.',
      'Lower fully under control.',
    ],
    why: 'A curl with the palms facing each other, which shares the work with the other muscles that bend the elbow. No study is cited for it.',
    src: [],
  },
  'db-hammer-curl': {
    name: 'Dumbbell Hammer Curl', load: 'dumbbell', group: 'Arms', plan: [2, 10, 15, 75],
    setup: 'Standing, palms facing each other.',
    cues: [
      'Elbows at your sides, thumbs up.',
      'Curl to shoulder height without swinging.',
      'Lower fully under control.',
    ],
    why: 'A curl with the palms facing each other, which shares the work with the other muscles that bend the elbow. No study is cited for it.',
    src: [],
  },

  /* ------------------------------------------------------------------ */
  /* Quads                                                               */
  /* ------------------------------------------------------------------ */
  'back-squat': {
    name: 'Barbell Back Squat', load: 'barbell', group: 'Quads', lower: true, plan: [3, 8, 12, 150],
    setup: 'In the rack, safety bar just below the bar\u2019s lowest point.',
    cues: [
      'Bar across your upper back, feet about shoulder width, toes turned out slightly.',
      'Take a breath and brace your midsection before each rep.',
      'Sit down between your hips with your knees tracking over your toes.',
      'Drive up through the whole foot, chest and hips rising together.',
    ],
    why: 'Built the quads, glutes and inner thighs together in a ten-week trial, and built more of the last two when taken deep.',
    src: ['kubo-2019', 'plotkin-2023'],
  },
  'front-squat': {
    name: 'Barbell Front Squat', load: 'barbell', group: 'Quads', lower: true, plan: [3, 6, 10, 150],
    setup: 'Bar in the J-cups at upper-chest height, safety bars just below the bar\u2019s lowest point.',
    cues: [
      'Rest the bar on the front of your shoulders with your elbows high and your fingertips under it.',
      'Brace, then sit straight down between your hips with your chest tall.',
      'Drive up through the whole foot, keeping your elbows up so the bar stays put.',
    ],
    why: 'Recruited the leg muscles as well as the back squat did, with less compressive force on the knee.',
    src: ['gullett-2009'],
  },
  'smith-squat': {
    name: 'Smith Squat', load: 'smith', group: 'Quads', lower: true, plan: [3, 8, 12, 150],
    setup: 'Feet slightly ahead of the bar, safety stops set.',
    cues: [
      'Bar across your upper back, feet shoulder width and a little in front of the bar.',
      'Brace, then sit straight down as far as is comfortable.',
      'Drive up through the whole foot without snapping your knees straight.',
    ],
    why: 'A squat on a fixed path with safety stops: simple to set up and to push hard on your own. Deep squats built more glute and inner-thigh muscle than half squats.',
    src: ['kubo-2019'],
  },
  'goblet-squat': {
    name: 'Goblet Squat', load: 'dumbbell', group: 'Quads', lower: true, one: true, plan: [3, 8, 15, 90],
    setup: 'One dumbbell held upright against your chest with both hands, feet about shoulder width.',
    cues: [
      'Keep the dumbbell against your chest and your elbows pointing down.',
      'Sit down between your hips as deep as you can with your heels down and your chest tall.',
      'Drive up through the whole foot.',
    ],
    why: 'A squat with the weight in front, like the front squat, that is easy to learn and to take deep. Deep squats built more glute and inner-thigh muscle than half squats.',
    src: ['gullett-2009', 'kubo-2019'],
  },
  'leg-press': {
    name: 'Leg Press', load: 'smith', group: 'Quads', lower: true, plan: [3, 8, 12, 150],
    setup: 'Quick-release leg press attachment, set up as the manufacturer instructs.',
    cues: [
      'Set the safety stops before you get into position.',
      'Feet shoulder width on the plate, hips and lower back flat on the pad.',
      'Lower until your knees are at about 90 degrees, then press without locking your knees.',
    ],
    why: 'Trains the thighs with the back supported. It worked the glutes less than the squat in the American Council on Exercise\u2019s comparison.',
    src: ['ace-glutes'],
  },
  'smith-split-squat': {
    name: 'Smith Split Squat', load: 'smith', group: 'Quads', lower: true, perSide: true, plan: [2, 8, 12, 90],
    setup: 'Front foot under the bar, rear foot back.',
    cues: [
      'Lower straight down until your rear knee is just above the floor.',
      'Keep your front heel down and push through the front foot.',
      'Finish all the reps on one side, then switch.',
    ],
    why: 'Split squats were classed among the exercises with very high glute activity in a systematic review, and they train one leg at a time.',
    src: ['krause-neto-2020'],
  },
  'db-split-squat': {
    name: 'Dumbbell Split Squat', load: 'dumbbell', group: 'Quads', lower: true, perSide: true, plan: [2, 8, 12, 90],
    setup: 'A dumbbell in each hand, one foot forward and one back.',
    cues: [
      'Lower straight down until your rear knee is just above the floor.',
      'Keep your front heel down and your torso tall.',
      'Finish all the reps on one side, then switch.',
    ],
    why: 'Split squats were classed among the exercises with very high glute activity in a systematic review, and they train one leg at a time.',
    src: ['krause-neto-2020'],
  },
  'bulgarian-split-squat': {
    name: 'Bulgarian Split Squat', load: 'dumbbell', group: 'Quads', lower: true, perSide: true, plan: [3, 8, 12, 90],
    setup: 'A dumbbell in each hand, the top of your rear foot on the bench behind you, front foot a long step ahead.',
    cues: [
      'Lower straight down until your front thigh is about level with the floor.',
      'Keep your front heel down and most of your weight on the front leg.',
      'Push through the front foot to stand. Finish all the reps on one side, then switch.',
    ],
    why: 'In trained rugby players, five weeks of this split squat improved squat strength and sprint times as much as back squats did.',
    src: ['speirs-2016'],
  },
  'smith-reverse-lunge': {
    name: 'Smith Reverse Lunge', load: 'smith', group: 'Quads', lower: true, perSide: true, plan: [2, 8, 12, 90],
    setup: 'Bar across your upper back, both feet under the bar, safety stops set.',
    cues: [
      'Step one foot straight back and lower until that knee is just above the floor.',
      'Lean your chest forward a little and keep the front heel down.',
      'Push through the front foot to stand. Finish all the reps on one side, then switch.',
    ],
    why: 'Lunges were classed among the exercises with very high glute activity in a systematic review.',
    src: ['krause-neto-2020'],
  },
  'db-reverse-lunge': {
    name: 'Dumbbell Reverse Lunge', load: 'dumbbell', group: 'Quads', lower: true, perSide: true, plan: [2, 8, 12, 90],
    setup: 'Standing, a dumbbell in each hand at your sides.',
    cues: [
      'Step one foot straight back and lower until that knee is just above the floor.',
      'Lean your chest forward a little and keep the front heel down.',
      'Push through the front foot to stand. Finish all the reps on one side, then switch.',
    ],
    why: 'Lunges were classed among the exercises with very high glute activity in a systematic review.',
    src: ['krause-neto-2020'],
  },

  /* ------------------------------------------------------------------ */
  /* Hamstrings and glutes                                               */
  /* ------------------------------------------------------------------ */
  'romanian-deadlift': {
    name: 'Barbell Romanian Deadlift', load: 'barbell', group: 'Hamstrings and glutes', lower: true, plan: [3, 8, 12, 120],
    setup: 'Bar taken from J-cups at mid-thigh height.',
    cues: [
      'Soften your knees, then push your hips straight back.',
      'Keep the bar close to your legs and your back flat.',
      'Lower until you feel a strong hamstring stretch, then drive your hips forward to stand.',
    ],
    why: 'A hinge that loads the hamstrings as they lengthen. It was one of two exercises that worked the inner hamstring more than the outer in a comparison of hamstring exercises.',
    src: ['zebis-2013'],
  },
  'db-romanian-deadlift': {
    name: 'Dumbbell Romanian Deadlift', load: 'dumbbell', group: 'Hamstrings and glutes', lower: true, plan: [3, 8, 12, 120],
    setup: 'Standing, a dumbbell in each hand in front of your thighs.',
    cues: [
      'Soften your knees, then push your hips straight back.',
      'Keep the dumbbells close to your legs and your back flat.',
      'Lower to a strong hamstring stretch, then drive your hips forward.',
    ],
    why: 'A hinge that loads the hamstrings as they lengthen. The Romanian deadlift was one of two exercises that worked the inner hamstring more than the outer in a comparison of hamstring exercises.',
    src: ['zebis-2013'],
  },
  'single-leg-rdl': {
    name: 'Single-Leg Romanian Deadlift', load: 'dumbbell', group: 'Hamstrings and glutes', lower: true, perSide: true, one: true, plan: [2, 8, 12, 75],
    setup: 'Standing on one leg with a soft knee, one dumbbell in the opposite hand.',
    cues: [
      'Push your hips back and let your free leg rise behind you, in line with your body.',
      'Keep your hips square to the floor and your back flat.',
      'Lower until you feel a strong stretch in the standing leg, then drive your hips forward to stand.',
    ],
    why: 'One of two exercises that matched the leg-curl machine for hamstring activity in the American Council on Exercise\u2019s comparison.',
    src: ['ace-hamstrings'],
  },
  deadlift: {
    name: 'Barbell Deadlift', load: 'barbell', group: 'Hamstrings and glutes', lower: true, plan: [3, 5, 8, 180],
    setup: 'Bar on the floor over the middle of your feet. With only small plates on it, raise it on blocks so it sits at mid-shin.',
    cues: [
      'Hinge down and grip the bar just outside your legs, shins touching it, back flat.',
      'Brace, then push the floor away, keeping the bar against your legs.',
      'Stand tall without leaning back, then lower the bar the same way.',
    ],
    why: 'Classed among the exercises with very high glute activity in a systematic review, and it trains the whole back of the body at once.',
    src: ['krause-neto-2020'],
  },
  'smith-hip-thrust': {
    name: 'Smith Hip Thrust', load: 'smith', group: 'Hamstrings and glutes', lower: true, plan: [3, 8, 12, 120],
    setup: 'Upper back on the bench, barbell pad on the bar.',
    cues: [
      'Bench edge just below your shoulder blades, feet flat so your shins are vertical at the top.',
      'Tuck your chin and drive through your heels until your hips are level with your knees.',
      'Squeeze for a second at the top, then lower under control.',
    ],
    why: 'Hip thrusts built as much glute muscle as squats in a training trial, while the squat built more thigh.',
    src: ['plotkin-2023', 'krause-neto-2020'],
  },
  'barbell-hip-thrust': {
    name: 'Barbell Hip Thrust', load: 'barbell', group: 'Hamstrings and glutes', lower: true, plan: [3, 8, 12, 120],
    setup: 'Upper back on the bench, barbell pad on the bar, bar rolled over your hips.',
    cues: [
      'Bench edge just below your shoulder blades, feet flat so your shins are vertical at the top.',
      'Tuck your chin and drive through your heels until your hips are level with your knees.',
      'Squeeze for a second at the top, then lower under control.',
    ],
    why: 'Hip thrusts built as much glute muscle as squats in a training trial, while the squat built more thigh.',
    src: ['plotkin-2023', 'krause-neto-2020'],
  },
  'cable-pull-through': {
    name: 'Cable Pull-Through', load: 'cable', group: 'Hamstrings and glutes', lower: true, plan: [3, 10, 15, 90],
    setup: 'Low pulley, rope, facing away.',
    cues: [
      'Face away with the rope between your legs and walk forward to lift the stack.',
      'Push your hips back with soft knees and a flat back.',
      'Drive your hips forward to stand tall. Your arms stay straight and only hold the rope.',
    ],
    why: 'A hinge loaded from behind, so the glutes are still working when you stand tall. No study has measured it.',
    src: [],
  },
  'step-up': {
    name: 'Dumbbell Step-Up', load: 'dumbbell', group: 'Hamstrings and glutes', lower: true, perSide: true, plan: [2, 8, 12, 75],
    setup: 'A sturdy step or box at knee height or lower, a dumbbell in each hand, one foot flat on the step.',
    cues: [
      'Lean forward a little and push through the heel of the top foot to stand on the step.',
      'Do not push off the floor with the lower foot.',
      'Lower yourself slowly. Finish all the reps on one side, then switch.',
    ],
    why: 'Step-ups gave the highest glute activity of any exercise in a systematic review of sixteen studies.',
    src: ['krause-neto-2020'],
  },
  'nordic-curl': {
    name: 'Nordic Hamstring Curl', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, plan: [3, 4, 8, 120],
    setup: 'Kneeling on a mat with your ankles held under the Smith bar, locked low with the barbell pad on it.',
    harder: 'a slower lowering phase, with less push from your hands',
    cues: [
      'Start tall on your knees with your hips straight and your hands ready in front of you.',
      'Lean forward as slowly as you can, keeping a straight line from knees to head.',
      'Catch yourself with your hands, push back up, and pull with your hamstrings to finish.',
    ],
    why: 'Training programmes that include it had about half the hamstring injuries, across studies of more than 8,000 athletes.',
    src: ['van-dyk-2019'],
  },
  'quadruped-hip-extension': {
    name: 'Quadruped Hip Extension', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, perSide: true, plan: [2, 12, 20, 45],
    setup: 'On your hands and knees on a mat, hands under your shoulders, knees under your hips.',
    harder: 'the same lift with a two-second pause at the top',
    cues: [
      'Keep one knee bent at 90 degrees and lift that leg until the thigh is level with your back.',
      'Push the sole of your foot toward the ceiling without arching your lower back.',
      'Lower slowly. Finish all the reps on one side, then switch.',
    ],
    why: 'Matched the squat for the largest glute muscle and beat it for the gluteus medius in the American Council on Exercise\u2019s comparison of eight exercises.',
    src: ['ace-glutes'],
  },
  'single-leg-glute-bridge': {
    name: 'Single-Leg Glute Bridge', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, perSide: true, plan: [2, 10, 15, 60],
    setup: 'On your back on a mat, one foot flat and close to your hips, the other knee held up.',
    harder: 'the same bridge with your upper back on the bench',
    cues: [
      'Flatten your lower back, then drive through the heel of the planted foot.',
      'Lift until your hips are in line with your knee and shoulders, and keep them level.',
      'Squeeze for a second at the top, lower under control, and finish one side before switching.',
    ],
    why: 'The one-legged bridge was one of nine exercises measured in a study of the trunk and hip muscles, and it needs no equipment.',
    src: ['ekstrom-2007'],
  },
  'side-lying-leg-raise': {
    name: 'Side-Lying Leg Raise', load: 'bodyweight', group: 'Hamstrings and glutes', lower: true, perSide: true, plan: [2, 12, 20, 60],
    setup: 'On your side on a mat, legs straight and stacked, head resting on your lower arm.',
    harder: 'the same raise with a two-second pause at the top',
    cues: [
      'Keep your hips stacked and your top leg a little behind you, toes pointing forward.',
      'Raise the top leg until you feel the side of your hip working. Do not roll back.',
      'Lower slowly. Finish all the reps on one side, then switch.',
    ],
    why: 'Raising the leg while lying on the side was among the best exercises for the gluteus medius in a study of rehabilitation exercises.',
    src: ['boren-2011'],
  },

  /* ------------------------------------------------------------------ */
  /* Calves                                                              */
  /* ------------------------------------------------------------------ */
  'smith-calf-raise': {
    name: 'Smith Calf Raise', load: 'smith', group: 'Calves', lower: true, plan: [3, 10, 15, 60],
    setup: 'Balls of the feet on a plate.',
    cues: [
      'Keep your knees straight but not locked.',
      'Lower your heels for a full stretch and pause for a second.',
      'Rise as high as you can and squeeze at the top.',
    ],
    why: 'Over twelve weeks, calf raises done standing with a straight knee grew the calf far more than raises done seated.',
    src: ['kinoshita-2023'],
  },
  'single-leg-calf-raise': {
    name: 'Single-Leg Calf Raise', load: 'dumbbell', group: 'Calves', lower: true, perSide: true, one: true, plan: [3, 10, 15, 60],
    setup: 'The ball of one foot on a plate, one dumbbell in the hand on that side, the other hand on the rack.',
    cues: [
      'Keep your knee straight but not locked.',
      'Lower your heel for a full stretch and pause for a second.',
      'Rise as high as you can, squeeze, and finish all the reps before switching.',
    ],
    why: 'Over twelve weeks, calf raises done standing with a straight knee grew the calf far more than raises done seated.',
    src: ['kinoshita-2023'],
  },

  /* ------------------------------------------------------------------ */
  /* Core                                                                */
  /* ------------------------------------------------------------------ */
  'hanging-knee-raise': {
    name: 'Hanging Knee Raise', load: 'bodyweight', group: 'Core', plan: [3, 8, 15, 60],
    setup: 'Dip and knee-raise attachment or pull-up bar.',
    harder: 'the same raise with straighter legs',
    cues: [
      'Start from a still position. No swinging.',
      'Curl your knees toward your chest by tilting your pelvis up.',
      'Lower slowly to the start.',
    ],
    why: 'As the captain\u2019s chair exercise, it ranked first for the obliques and second for the front of the abdomen of thirteen exercises.',
    src: ['ace-abs'],
  },
  'hanging-leg-raise': {
    name: 'Hanging Leg Raise', load: 'bodyweight', group: 'Core', plan: [3, 5, 12, 75],
    setup: 'Hanging from the pull-up bar, or supported on the knee-raise attachment, with your legs straight.',
    harder: 'the same raise with your toes brought all the way to the bar',
    cues: [
      'Start from a still position. No swinging.',
      'Raise your straight legs until they are level with the floor, tilting your pelvis up.',
      'Lower slowly to the start.',
    ],
    why: 'The harder form of the hanging knee raise, which ranked first for the obliques and second for the front of the abdomen of thirteen exercises.',
    src: ['ace-abs'],
  },
  'cable-crunch': {
    name: 'Cable Crunch', load: 'cable', group: 'Core', plan: [3, 10, 15, 60],
    setup: 'High pulley, rope, kneeling.',
    cues: [
      'Kneel facing the pulley with the rope held beside your head.',
      'Curl your ribs toward your hips, rounding your back.',
      'Keep your hips still. Do not sit back. Return slowly.',
    ],
    why: 'A crunch with a weight that can be raised step by step. Training the abdominal muscles builds them; it did not remove the fat over them in a six-week trial.',
    src: ['vispute-2011'],
  },
  'bicycle-crunch': {
    name: 'Bicycle Crunch', load: 'bodyweight', group: 'Core', perSide: true, plan: [3, 10, 20, 45],
    setup: 'On your back on a mat, fingertips behind your ears, shoulders lifted off the floor.',
    harder: 'the same crunch with a two-second pause on each side',
    cues: [
      'Bring one knee toward your chest as you straighten the other leg just above the floor.',
      'Turn your opposite shoulder toward the bent knee, then change sides smoothly.',
      'Keep your lower back on the mat and do not pull on your neck.',
    ],
    why: 'First of thirteen exercises for the front of the abdomen, and second for the obliques, in the American Council on Exercise\u2019s study.',
    src: ['ace-abs'],
  },
  'barbell-rollout': {
    name: 'Barbell Rollout', load: 'bodyweight', group: 'Core', plan: [3, 5, 12, 90],
    setup: 'Kneeling on a mat, hands on the barbell at shoulder width, a small round plate on each end.',
    harder: 'a longer reach, then the same from your feet',
    cues: [
      'Brace hard and tuck your hips under so your lower back cannot arch.',
      'Roll the bar forward as far as you can without your hips sagging.',
      'Pull the bar back toward your knees with your arms straight.',
    ],
    why: 'Roll-outs produced the highest abdominal activity of the exercises compared with the crunch and the sit-up.',
    src: ['escamilla-2010'],
  },
  'pallof-press': {
    name: 'Pallof Press', load: 'cable', group: 'Core', perSide: true, plan: [2, 10, 12, 60],
    setup: 'Pulley at chest height, one strap handle, standing side-on to it.',
    cues: [
      'Hold the handle at your chest in both hands and step out until the cable is tight.',
      'Press your hands straight out in front of you. Do not let your body turn toward the pulley.',
      'Pause for a second with your arms straight, then bring your hands back to your chest.',
    ],
    why: 'Trains the trunk to resist turning, the demand McGill\u2019s laboratory found in one-armed cable pulls. No study has measured the Pallof press itself.',
    src: ['fenwick-2009'],
  },
  'mcgill-curl-up': {
    name: 'McGill Curl-Up', load: 'bodyweight', group: 'Core', plan: [3, 5, 8, 45],
    setup: 'On your back on a mat, one knee bent and one leg straight, hands under the small of your back.',
    harder: 'the same curl-up with your elbows lifted off the floor',
    cues: [
      'Keep the arch in your lower back. Your hands are there to feel it.',
      'Lift your head and shoulders just clear of the floor and hold for up to 10 seconds.',
      'Lower, rest for a breath, and repeat. Change the bent leg halfway.',
    ],
    why: 'One of the three exercises McGill\u2019s laboratory studied for a stable spine: it works the abdominal wall while the back stays still.',
    src: ['mcgill-2009'],
  },
  'side-plank': {
    name: 'Side Plank', load: 'bodyweight', group: 'Core', perSide: true, plan: [3, 5, 8, 45],
    setup: 'On your side on a mat, propped on your forearm with your elbow under your shoulder.',
    harder: 'the same hold with your top leg raised',
    cues: [
      'Lift your hips until your body is straight from head to feet.',
      'Hold for up to 10 seconds without letting your hips drop or turn.',
      'Lower, rest for a breath, and repeat. Finish one side before switching.',
    ],
    why: 'One of the three exercises McGill\u2019s laboratory studied for a stable spine: it trains the muscles down the side of the trunk and hip.',
    src: ['mcgill-2009', 'ekstrom-2007'],
  },
  'bird-dog': {
    name: 'Bird Dog', load: 'bodyweight', group: 'Core', perSide: true, plan: [3, 5, 8, 45],
    setup: 'On your hands and knees on a mat, hands under your shoulders, knees under your hips.',
    harder: 'the same reach, drawing a small square with the raised hand and foot',
    cues: [
      'Reach one arm forward and the opposite leg back until both are level with your body.',
      'Hold for up to 10 seconds with your hips and shoulders level.',
      'Sweep the hand and knee back under you and repeat. Finish one side before switching.',
    ],
    why: 'One of the three exercises McGill\u2019s laboratory studied for a stable spine: it works the back and hip muscles while the spine stays still.',
    src: ['mcgill-2009', 'ekstrom-2007'],
  },
  plank: {
    name: 'Front Plank', load: 'bodyweight', group: 'Core', plan: [3, 5, 8, 45],
    setup: 'Face down on a mat, propped on your forearms with your elbows under your shoulders.',
    harder: 'the same hold with your elbows further forward',
    cues: [
      'Lift your hips until your body is straight from head to heels.',
      'Squeeze your glutes and brace your midsection. Hold for up to 10 seconds.',
      'Lower, rest for a breath, and repeat.',
    ],
    why: 'One of nine exercises measured in a study of the trunk and hip muscles. Done as short holds repeated, it stays strict to the last one.',
    src: ['ekstrom-2007'],
  },
  'copenhagen-plank': {
    name: 'Copenhagen Plank', load: 'bodyweight', group: 'Core', perSide: true, plan: [2, 5, 12, 60],
    setup: 'On your side beside the bench, propped on your forearm, the ankle of your top leg resting on the bench.',
    harder: 'a slower lowering phase',
    cues: [
      'Lift your hips until your body is straight, pressing the top leg down into the bench.',
      'Bring your lower leg up to meet the bench, then lower your hips under control.',
      'To make it easier, rest your knee on the bench instead. Finish one side before switching.',
    ],
    why: 'A programme built on this one exercise for the inner thigh cut groin problems by 41% in a trial with football players.',
    src: ['haroy-2019'],
  },
};

for (const [id, ex] of Object.entries(EXERCISES)) {
  ex.id = id;
  ex.lower = Boolean(ex.lower);
  ex.perSide = Boolean(ex.perSide);
  ex.one = Boolean(ex.one);
}

/** Never something every object has, such as "constructor". */
export const isExercise = (id) => typeof id === 'string' && Object.hasOwn(EXERCISES, id);

/** The ids of the exercises of a muscle group, in the order they are listed above. */
export function exercisesIn(group) {
  return Object.keys(EXERCISES).filter((id) => EXERCISES[id].group === group);
}

/** What a program starts an exercise at: one place in a day, with no alternate. */
export function defaultSlot(exerciseId) {
  const [sets, lo, hi, rest] = EXERCISES[exerciseId].plan;
  return { exercise: exerciseId, sets, lo, hi, rest, alternate: null };
}
