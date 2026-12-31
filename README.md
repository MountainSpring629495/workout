# Workout tracker

An offline workout tracker that runs as a Home Screen web app on an iPhone. It prescribes a program (one of two that are built in, or one you put together yourself from a library of 75 exercises), shows how each lift is done, records every set, decides when to add weight, and shows progress after each workout and on a dashboard.

Everything happens on the phone. There is no account, no server and no analytics, and the app makes no request to any other site: the page's Content Security Policy allows only its own address, and the tests fail if anything tries.

**This repository is public and holds only the app. The training log lives in the phone's storage and must never be added here.** A backup exported from the app is a training log. `.gitignore` leaves out files named like one, and a test fails if one turns up.

## How it is built

Plain HTML, CSS and JavaScript modules. No build step and no run-time dependencies, so the files in this repository are exactly the files the phone runs.

| File | What it holds |
|---|---|
| `index.html`, `styles.css` | The page and its styles |
| `engine.js` | The calculation rules: loadable weights, progression, warm-ups, records, weeks and streaks. No screen, storage or clock |
| `exercises.js` | The exercise library: every exercise with its setup line, technique cues, the sets and reps it starts at, and why it is here |
| `program.js` | The two built-in programs (Overall and Focus): their days, and what each day holds |
| `form.js` | The drawing of every exercise: a jointed figure and the two ends of one repetition. No screen and no clock |
| `model.js`, `storage.js` | The stored document, its checks and migrations, and reading and writing it on the phone |
| `session.js` | A workout in progress (sets, rest timer, swaps, finishing), which program the phone follows, and the building of a program of the owner's own |
| `analytics.js` | The figures on the Progress tab, worked out from the log. No screen, storage or clock |
| `themes.js` | The colour themes and Home Screen icons that can be chosen, by name |
| `app.js`, `ui.js`, `screens/` | The screens and what they do. `screens/formview.js` puts the drawings on the page and moves them; `screens/profile.js` is the choice of program, `screens/builder.js` the building of one, and `screens/library.js` the exercise library |
| `charts.js`, `format.js` | The dashboard's charts and the words and numbers on screen |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and the Home Screen icons |
| `version.js` | The app version shown in Settings |
| `tests/`, `tools/` | Tests and development tools. Not used by the app |
| `CUES.md` | Every exercise's setup line and cues, laid out for review |
| `LIBRARY.md` | Every exercise in the library with why it is here, and the studies behind it, with links |

## How it looks

The app follows the phone's appearance, with nothing to set in the app. It is light or dark as the phone is, and with the phone's Appearance on Automatic it changes at sunset and sunrise with everything else, also while it is open.

The look is the phone's own: glass over light.

- **Light.** The page is lit from the top, softly, in the colour of the theme. That light belongs to the frame and does not scroll; everything else moves over it.
- **Glass.** What holds content is a pane that lets the light through and is lit along its upper edge. On a dark page a pane is smoked glass, which holds the light back so that what is written on it stays clear. What floats over the content (the bar at the top, the tab bar, sheets, the rest timer) is clearer glass that blurs what passes behind it and is rimmed with light. The tab that is open is marked by a second piece of glass that slides from one tab to the next.
- **Type.** The system face, which on the phone is San Francisco, in the phone's own text sizes (34, 28, 22, 20, 17, 15, 13 and 12) and three weights, with figures in its rounded cut. Nothing is downloaded and no face is named for a rule of its own; a test checks both. Buttons, titles and labels are in title case; sentences are sentences.
- **Colour.** One accent, chosen by the owner: the main action, what is selected, what is done, the data in a chart. A good or a bad result keeps a colour of its own whatever the theme, and always carries a mark or a word as well.
- **Icons.** One family of original drawings in `ui.js`: line drawings for what you tap to do something, solid shapes for the four tabs and for marks such as a record.

A tab has its title in large type at the top of the page; once that has scrolled away, the bar shows it small. In a workout, every set has its two steppers and its button, and the set to do next is the one that stands out. Reduce Transparency, Increase Contrast and Reduce Motion are respected: panes and glass turn solid, the light behind the page is switched off, and nothing moves.

Nothing uses `position: fixed` (a test forbids it), and nothing sticks to the top of the area that scrolls either: the bars are laid over one frame the height of the screen. A bar that sticks keeps inside the padding of the area it scrolls in, and that padding is the status area, so on a phone with a notch it would sit that much too low. Under each bar the content fades into the frame's own background, which the bar paints again along its edge of the frame. That is why the light behind the page is given in pixels from the top or from the bottom edge: so that the two line up exactly.

**The strip at the top of a Home Screen app.** Opened from the Home Screen of an iPhone, the page is laid out below the status bar, with no inset of its own to keep clear of. From iOS 26.1 the phone also lays a fade of its own over the first few pixels of the page, on top of whatever is drawn there, and a page has no way to switch that off. So nothing is put there: when the phone says the app was opened from its Home Screen (`navigator.standalone`, which only iOS has), the app marks the page (`data-home="ios"`) and the styles start every screen, and every bar, 20 pixels lower (`--edge-gap`, which is part of `--safe-top`). In a browser the gap is zero. Version 1.3.0 did not leave it, and the date at the top of Today was cut into.

### Motion

Nothing on a screen just appears or vanishes. What moves, moves for a reason: to show where something came from or went.

- **From one screen to the next.** Going deeper, the new screen comes in from the right while the one that is left falls back to the left and fades; going back is the same in reverse. Between tabs both move a short way, toward the side the tab is on. What is in the bar at the top arrives with its screen, and what a screen floats at the bottom rises into place.
- **Under the finger.** A button, a tile or a row gives at once when it is pressed and springs back when it is let go.
- **Controls.** The choice that is on in a row of choices is marked by a knob that slides to the next one, as the glass does in the tab bar. (Until version 1.5.0 that glass jumped. The tab bar was taken off the page and put back whenever the screen above it changed, and a thing that is put back starts afresh. `morph` in `ui.js` now takes out what is no longer wanted first, so what stays is never moved, and a test holds it to that.)
- **Sheets.** A sheet springs up from the bottom and what is behind it steps back a little. It can be pulled down by its handle: it follows the finger, and closes if it is let go far enough down or with a flick.
- **Lists.** When the open exercise of a workout changes, the list slides to its new order and the card opens out from the row it was. In the program builder an exercise moved up or down slides past its neighbour.
- **Charts.** A line is drawn in from the left when its chart first appears.

The screen that is left is taken off the page and put in a layer of its own behind the app while it moves off. That layer is a closed tree (a shadow root, given the page's own styles), so nothing that looks for something on the page ever finds the old screen in it. `flip()` in `ui.js` is what makes a list slide: it notes where each keyed thing is, makes the change, and moves each from where it was to where it now is.

With Reduce Motion on, none of this happens by itself: screens change at once, and nothing slides, springs or is drawn in. A page or a sheet that is under the finger still follows it, and then settles at once.

### Proper form, drawn

Every exercise has a drawing of how it moves: a jointed figure in the colour of the text, what it lifts in the colour of the theme, and what it stands on or pulls against in grey. It is shown beside the set-up line on the open exercise of a workout, in the exercise sheet of the Program tab, beside an alternate before a swap, and, as a still picture, on every tile of the exercise library.

When a drawing comes onto the screen it goes through the repetition three times and then rests at the start, so nothing moves for longer than it takes to show the lift. A tap plays it again. With Reduce Motion on, nothing moves at all: both ends of the repetition are shown in one still picture, the far end faint.

The drawings are original and are made in the app, with no pictures to download. `form.js` holds a figure with fixed bone lengths and, for each exercise, where the repetition starts and where it turns round: where the hips are, how far the back leans, and where the hands and feet are (the elbows and knees are worked out), or the angles of a limb outright. The figure is posed at any point between the two. Most lifts are seen from the side; raises, pull-ups, chin-ups and pulldowns from the front; the Pallof press and the two cable flies from above, with a word under the drawing to say so. `tests/form.test.js` holds every one of the 75 to the same rules through the whole movement: a hand never leaves its bar, a planted foot, knee or hand never slides, no bone stretches, nobody sinks into the floor, and a Smith bar only moves along its rail.

They show the shape of the movement, not anatomy, and like the cues they are drafts that no coach has checked.

### Themes

Settings, Theme offers ten colours: green, teal, blue, indigo, purple, pink, red, orange, gold and graphite. `themes.js` lists them and `styles.css` has a block for each, with its accent for a light page, its accent for a dark page, and the two colours of the light behind everything. The choice is kept with the settings and is an attribute on the page (`data-tint`); the styles do the rest.

To add a theme, add it to `TINTS` in `themes.js`, add its two blocks and its disc class (`.c-<id>`) to `styles.css`, and add a tile for it to `tools/make-icons.mjs`. `tests/themes.test.js` then works out, from the styles themselves, the contrast of everything written on glass in that theme, light and dark, where the light behind the page is strongest, and fails below 4.5 to 1.

### The Home Screen icon

Settings, App Icon offers four drawings (barbell, dumbbell, plate, bars) on twelve tiles (the ten theme colours, black and white): forty-eight icons, all original, kept in `icons/` as `app-<drawing>-<tile>.png`. `npm run icons` draws them all again with the browser the tests use, and `node tools/make-icons.mjs --all <folder>` writes them as SVG files to compare.

The phone takes a web app's icon at the moment the app is added to the Home Screen, and never looks again. So what the choice does is set the icon the page names (its `apple-touch-icon` link) for the next time it is added. The screen says what that means in practice:

- **In Safari**, choose the icon, then Share, Add to Home Screen.
- **From an app already on the Home Screen**, it is a move: export a backup, open the app's link in Safari (the screen copies it, with the icon in it as `?icon=<id>`), add it to the Home Screen, restore the backup in the new copy, and remove the old one. The new icon is a second copy of the app and starts empty, which is why the log goes across as a backup.

An address that carries `?icon=<id>` sets that icon and, in a browser, opens on the screen that shows how to add the app.

## Overall or Focus

A phone follows one program: one of the two that are built in, or one the owner has built (see the next section). Set-up asks which, straight after Get Started, and Settings, Program changes it later; so does the row at the foot of the Program tab.

- **Overall** is the program of the brief: Upper A, Lower A, Upper B, Lower B, with every muscle group trained twice a week. 62 working sets a week.
- **Focus** puts the glutes first, on the same rack and under the same rules: Glutes A, Upper, Glutes B, Glutes C. 54 working sets a week, 20 of them for the glutes and hamstrings against 9 in Overall, with shoulders and back on two days.

| Day | Exercises (sets x reps) |
|---|---|
| Glutes A | Smith Hip Thrust 3 x 8-12, Barbell Romanian Deadlift 3 x 8-12, Smith Split Squat 2 x 8-12 per side, Side-Lying Leg Raise 2 x 12-20 per side, Hanging Knee Raise 2 x 8-15 |
| Upper | Seated Smith Shoulder Press 3 x 8-12, Lat Pulldown 3 x 8-12, Seated Cable Row 3 x 8-12, Incline Smith Press 2 x 8-12, Cable Lateral Raise 3 x 12-15 per side, Face Pull 2 x 12-15 |
| Glutes B | Smith Squat 3 x 8-12, Cable Pull-Through 3 x 10-15, Smith Reverse Lunge 2 x 8-12 per side, Single-Leg Glute Bridge 2 x 10-15 per side, Pallof Press 2 x 10-12 per side |
| Glutes C | Smith Hip Thrust 3 x 8-12, Cable Pull-Through 2 x 10-15, Side-Lying Leg Raise 2 x 12-20 per side, Cable Lateral Raise 3 x 12-15 per side, Lat Pulldown 2 x 8-12, Hanging Knee Raise 2 x 8-15 |

Focus is a draft of this app's, not part of the brief and not checked by a coach. What it rests on:

- Hip thrusts and squats built the glutes about equally in untrained people over nine weeks, and the squat built more thigh ([Plotkin and others, 2023](https://pubmed.ncbi.nlm.nih.gov/37877099/)). Focus has both, and leads two of its three days with the thrust.
- More weekly sets for a muscle bring more growth, a relationship established up to about ten sets a week ([Schoenfeld, Ogborn and Krieger, 2017](https://doi.org/10.1080/02640414.2016.1210197)). Focus gives the glutes and hamstrings twenty, and ease-in halves the first two weeks of it.
- Raising the leg while lying on the side, and squatting on one leg, were among the exercises that worked the gluteus medius hardest when its activity was measured ([a 2011 study of rehabilitation exercises](https://pubmed.ncbi.nlm.nih.gov/22034614/)). That is the muscle at the upper side of the hip, and Focus has a side-lying raise and two single-leg lifts for it.
- Training the middle does not take fat off the middle: six weeks of abdominal exercise changed neither waist nor abdominal fat ([Vispute and others, 2011](https://pubmed.ncbi.nlm.nih.gov/21804427/)). So Focus makes no claim about the waist. It trains the trunk to hold still (knee raises, the Pallof press) and builds the hips, the shoulders and the back.

Both programs obey the same rules, and tests hold them to it: compound lifts first at 3 x 8-12, a lift that comes up twice keeps one rep range because it has one record, and no day needs dumbbells, which come in only as alternates.

Changing the program keeps everything that has been logged. A lift that is in both (twelve are) carries its weights across, the new program starts at its first day, and the workouts of the other program stay in Progress. It cannot be changed in the middle of a workout. The choice is part of the stored document (`settings.profile`), so it travels with a backup; a log from before there was a choice follows Overall.

## A program of your own

"Build Your Own", under the two built-in programs, opens the builder. A program is put together the way a playlist is:

1. Give it a name. It starts with one day; "Add Day" adds another, up to seven.
2. "Add Exercises" opens the library. Each exercise is a tile with its drawing; a tap adds it to the day, and a second tap takes it out. A tray at the foot of the screen says what the day now holds. The circled "i" on a tile opens the exercise in full.
3. Back in the builder the day lists its exercises in the order they will be done. The arrows move one up or down. A tap on one opens its sets, its rep range and its rest, each of which can be changed, and the way to take it out of the day.
4. "Save". At set-up the new program is the one the phone then follows; later, the app asks whether to follow it.

A new program can also start as a copy of Overall, of Focus, or of another of your own. One that is saved can be changed again from the Program tab or the list of programs, and deleted when it is not the one being followed.

What the app does with it:

- It is progressed by the same rules as the built-in programs. Each exercise is added at the sets and reps it usually starts at (`plan` in `exercises.js`), ease-in applies, and the first lift of a day gets warm-up sets.
- **The week is as long as the program.** Rule 12 of the brief sets the weekly target at 4 sessions. For Overall and Focus it still is. For a program of your own the target is its number of days, so a three-day program has a full week, and a streak, at three sessions. This is the one place the app departs from the brief, and only for programs the brief did not have.
- A lift that is also in another program keeps its one record of weights.
- What is being built is a draft kept in the stored document, so closing the app, or going back out of the builder, loses nothing. Nothing follows a draft until it is saved, and the list of programs shows the way back to one that is unfinished. Only a draft with nothing of the owner's in it (no name, one empty day, or a copy that was not touched) is dropped without a word.
- Changing a program keeps the days that were kept, with their history. A workout is logged with the name its day had (`dayName`), so the log still reads properly after a day is renamed or removed, or a whole program deleted. The lifts of a program that is gone keep their history on the Progress tab.
- The program of a workout in progress cannot be saved over, and the program that is followed cannot be deleted.
- A day holds an exercise once (it has one record of its weights), up to 14 exercises; a phone keeps up to 12 programs, and says so before a thirteenth is started.
- A copy of Overall or Focus keeps their alternates, so its lifts can still be swapped. An exercise added to a day in its own right stops being another lift's alternate there, and saving a program again puts its swaps back to the lifts it lists, because their places may have moved.
- The builder says what the engine does: weight goes up once every set reaches its rep goal, which is the top of the range, or more where the next weight that can be loaded is a big step up.

## The exercise library

75 exercises, in `exercises.js`: the 38 of the two built-in programs and their alternates, and 37 more for a program of your own. Every one can be done on the rack, cable stack, bench, bars and dumbbells the app is set up for, can be loaded and progressed by the engine, and has a drawing. The Program tab and Settings both open it.

Each exercise says why it is here, in a sentence or two, and names the study it rests on: for example that hip thrusts built as much glute muscle as squats, that programmes with the Nordic hamstring curl had about half the hamstring injuries, or that calf raises done standing grew the calf far more than raises done seated. Four of the brief's own lifts have no study behind them, and say so. `LIBRARY.md` lists every exercise with its reason and links to all 37 sources; the app itself shows the names of the studies without links, because it asks no other site for anything.

The reasons are summaries written for this app, not quotations. Several of the studies measured muscle activity in a single session, which shows what an exercise works, not what it builds. Nothing here has been checked by a coach or a clinician.

Holds (the planks, the bird dog, the McGill curl-up) are counted in reps, each a hold of up to ten seconds, so they are logged and progressed like every other bodyweight exercise.

## What the Progress tab shows

Four views, so that no one of them is long. They lie side by side: a tap on the control at the top goes to one, and a swipe left or right turns to the next, with the page following the finger and the knob of the control moving with it. A swipe that starts on a chart is left to the chart, which is stroked along to read it. Every chart has a tap tooltip and a table.

- **Overview.** This week (sessions, sets, time, records), a few highlights in plain words (the lift that has gained most in four weeks, the one that has gone longest without a step up, recent records, sessions done against sessions planned), the twelve-week consistency strip with the streak and the share of planned sessions kept, and the latest workouts.
- **Lifts.** One lift as a line by session (best estimated 1RM, top-set weight or volume) over four weeks, twelve weeks or all time, and every lift in a list with where it stands and how far it has moved. A lift opens a screen of its own with its bests and every session of it.
- **Training.** Volume for one workout day at a time, how exercises ended (step up, hold, miss), weekly sets by muscle group against the plan, and sets or minutes per week.
- **Records.** Every record, most recent first.

Volume (weight times reps) is only ever compared like with like: a lift with the same lift, a workout with earlier workouts of the same day. Bar weight and stack weight are not comparable, so they are never added into one weekly total. `analytics.js` holds the arithmetic, and `tests/analytics.test.js` checks it against logs whose answers are known.

## Run it on a computer

Node.js is the only tool needed, and only for development. The app was built and tested with version 26.

```
npm run serve
```

The app is then at `http://localhost:4173`. The server behind that command takes options when it is started directly:

- `node tools/serve.mjs --base /workout/` serves the app under a sub-path, the way GitHub Pages does.
- `node tools/serve.mjs --offline` uses the real service worker. Without it, an edited file always shows on reload.
- `node tools/serve.mjs --lan` also answers other devices on the same Wi-Fi and prints the address to open on the phone. Windows may ask whether to let Node through its firewall. This is for a first look before the app is published: over plain http the phone cannot save the app for offline use, and what is logged there stays in that preview.

## Tests

```
npm test
```

Unit tests: every worked example and rule of the calculation engine, both built-in programs, the change from one to the other, a program of the owner's own from the first exercise added to a backup and a restore, every entry of the exercise library and its sources, the drawing of every exercise through its whole movement, a workout from start to finish, the stored document, the figures on the Progress tab, the themes (every one of them readable, light and dark), the wording, and checks on the files themselves (the offline file list is complete, every icon is there, the versions agree, every address is relative, nothing can call another site, the fonts are the phone's own, nothing personal is in the repository).

```
npm run test:ui
```

Drives the whole app in a browser set up like the phone: 402 by 874, device scale 3, touch. It goes through first-run setup with its choice of program (and builds, follows and deletes one of its own there), a full workout, the drawings (moving, at rest, and still for Reduce Motion), a change of program and back, a program built from the library (searched, narrowed to a muscle group, reordered, given its own sets and rest, left unfinished across a restart, saved, followed, and put away again), the summary, the dashboard and a lift's own screen, turning the Progress views with a finger (a drag, a flick, the give at the first view, a drag on a chart, an up-and-down scroll), what moves from one screen to the next and a sheet pulled down by its handle, a change of theme and of icon, resuming after a reload, backup and restore, dark mode, a notch and a Home indicator (on a tab and on a pushed screen), the strip left empty at the top of an app on an iPhone's Home Screen, working with the server gone, and installing an update. It fails on any request that leaves the app's own address, and on any control smaller than 44 by 44.

It uses a Chromium-family browser already on the computer and downloads nothing: Edge or Chrome, or on Windows the WebView2 runtime when neither can be started.

```
npm run test:webkit
```

The same steps on WebKit, the engine that Safari and every browser on an iPhone use. WebKit is not on a computer by itself, so this run needs two downloads, once:

```
npm install
npx playwright-core install webkit
```

The first fetches Playwright's library, the one development-only package in `package.json` (about 13 MB). The second fetches Playwright's build of WebKit (about 65 MB, kept in Playwright's own folder, not in this repository). The app itself still needs nothing installed.

| Variable | Use |
|---|---|
| `BROWSER_PATH` | The browser to start, when it is not found by itself |
| `BROWSER_DEBUG_URL` | A browser that is already running with remote debugging, for example `http://127.0.0.1:9222` |
| `UI_ENGINE=webview2` | On Windows, go straight to the WebView2 runtime |
| `UI_ENGINE=webkit` | Run on WebKit. The same as `npm run test:webkit` |
| `WEBVIEW2_SDK` | The folder holding the WebView2 SDK files, when they are not found by themselves |
| `UI_SHOTS` | A folder to save a screenshot of every screen into |

**What these tests do not cover.** Playwright's WebKit is the engine, not Safari on an iPhone. It has no Home Screen, no notch (the step that checks the layout under one runs on Chromium only), no share sheet, no keypad and no sound, it does not blur what is behind glass, it does not draw the fade that iOS lays over the top of a Home Screen app (the tests check only that the app leaves that strip empty), and it cannot show what the service worker asks the network for (the Chromium run can). The tests check that the page names the chosen icon; that iOS then takes it is something only the phone can show. The test that counts is still the one on the phone:

1. Install from Safari, and leave "Open as Web App" on.
2. Switch on airplane mode and open the app from the Home Screen.
3. Complete a workout.
4. Close the app in the middle of a workout and open it again.
5. Export a backup.
6. Look at the tab bar and the status area in light and in dark. The first line of every screen, and the buttons in a bar, should be whole and sharp: nothing cut into or blurred by the fade under the status bar.
7. In Settings, under "On This Phone", check that Storage reads "Protected" and note what Screen reads. The app is drawn for 402 by 874.
8. Choose another icon under Settings, App Icon, follow the steps on that screen, and check that the Home Screen shows it.
9. Open an exercise in a workout and watch its drawing: it should play three times and rest, play again at a tap, and stay sharp while it moves.
10. On the Progress tab, swipe left and right between the four views. The page should follow the finger and settle without a jump, and the page should still scroll up and down.
11. Build a program of your own: add a few exercises from the library, move one, change its sets, save it, follow it and start its first workout. Close the app half way through building one and check it is still there.
12. Go into a screen and back, switch tabs, open a sheet and pull it down by its handle. Nothing should flicker, and nothing of the screen that was left should stay behind.

## Publish it

The app is a GitHub Pages project site, served from this repository as it stands, at https://mountainspring629495.github.io/workout/.

GitHub serves the site from the `gh-pages` branch, which is kept identical to `main`. GitHub Pages switched itself on the first time a branch with that name was pushed, so nothing was set by hand in the repository's settings. To publish a copy from another repository:

1. Put these files on the `main` branch of a public repository.
2. Run `npm run deploy`. It pushes `main`, and the same commit to a branch called `gh-pages`.
3. The site appears at `https://<username>.github.io/<repository>/`, usually within a few minutes. If it does not, open **Settings**, then **Pages**, in the repository, set **Source** to **Deploy from a branch**, choose `gh-pages` and `/ (root)`, and **Save**.
4. On the phone, open that address in Safari, choose Share, then Add to Home Screen, and leave "Open as Web App" on. Open it once while online; after that it works without a connection.

The empty `.nojekyll` file tells GitHub Pages to serve the files untouched.

Commits in a public repository show their author's name and email address. The commits here carry GitHub's no-reply address for the account, set for this repository alone with `git config user.email`. On another computer, set it again before the first commit: Git's own default there may be a personal address.

## Release a new version

1. Give `APP_VERSION` in `version.js`, `VERSION` in `sw.js` and `version` in `package.json` and `package-lock.json` the same new number. The phone only notices a release when the number in `sw.js` changes.
2. If a file was added to or removed from the app, update the `ASSETS` list in `sw.js`.
3. Run `npm test`, `npm run test:ui` and `npm run test:webkit`. The unit tests fail if the versions differ or the list is wrong.
4. Commit, then run `npm run deploy`. It pushes `main`, and the same commit to `gh-pages`, which is the branch the site is served from: a release that reaches only `main` never reaches the phone. The site follows within a few minutes.

The phone finds the new version the next time the app is opened with a connection, downloads it in the background, and shows "Update Ready". It never restarts by itself, and the Update button is switched off while a workout is in progress.

## Change a program, an exercise or its cues

The built-in programs are in `program.js`; the exercises, with their cues and the reason each is in the library, are in `exercises.js`. After changing either, run `npm run cues` to rewrite `CUES.md` and `npm run library` to rewrite `LIBRARY.md`. Tests fail while a file and the app disagree.

A new exercise needs a known kind of load, a muscle group, a setup line, two to four cues, the sets and reps it starts at, a sentence on why it is here, and its sources (each with a link in `tools/sources.mjs`), or none and the plain statement that no study is cited. It also needs its drawing in `form.js`: a test fails until it has one, and until the figure holds together through the movement. To look at the drawings while changing them, pose one with `formParts(id, u)` for `u` from 0 to 1.

The log stores each exercise by its id. Changing a name, a setup line or a cue is safe. Changing or removing an id leaves the old workouts in the log and on their summaries, but takes that exercise off the dashboard and starts its progression again under the new id.

## Data

One versioned JSON document in the phone's IndexedDB, written after every change, with the previous good copy kept beside it. `model.js` checks and migrates it; a backup is the same document as a file. The choice of theme and icon is part of it (`settings.appearance`), and so are the program the phone follows (`settings.profile`), the programs the owner has built (`programs`) and the one being built (`draft`), so all of it travels with a backup. A stored program is kept only whole, and an exercise this version does not know is left out of it, so a backup from a newer version still loads. A new set-up starts with the weights of a pair of Bowflex SelectTech 552 dumbbells; a document from before that keeps whatever list it had. Removing the Home Screen icon removes the data, so the app asks for a backup after every fourth workout.
