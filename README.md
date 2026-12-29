# Workout tracker

An offline workout tracker that runs as a Home Screen web app on an iPhone. It prescribes a four-day program (one of two, chosen at set-up), shows how each lift is done, records every set, decides when to add weight, and shows progress after each workout and on a dashboard.

Everything happens on the phone. There is no account, no server and no analytics, and the app makes no request to any other site: the page's Content Security Policy allows only its own address, and the tests fail if anything tries.

**This repository is public and holds only the app. The training log lives in the phone's storage and must never be added here.** A backup exported from the app is a training log. `.gitignore` leaves out files named like one, and a test fails if one turns up.

## How it is built

Plain HTML, CSS and JavaScript modules. No build step and no run-time dependencies, so the files in this repository are exactly the files the phone runs.

| File | What it holds |
|---|---|
| `index.html`, `styles.css` | The page and its styles |
| `engine.js` | The calculation rules: loadable weights, progression, warm-ups, records, weeks and streaks. No screen, storage or clock |
| `program.js` | The two programs (Overall and Focus): their days, exercises, setup lines and technique cues |
| `form.js` | The drawing of every exercise: a jointed figure and the two ends of one repetition. No screen and no clock |
| `model.js`, `storage.js` | The stored document, its checks and migrations, and reading and writing it on the phone |
| `session.js` | A workout in progress: sets, rest timer, swaps, finishing |
| `analytics.js` | The figures on the Progress tab, worked out from the log. No screen, storage or clock |
| `themes.js` | The colour themes and Home Screen icons that can be chosen, by name |
| `app.js`, `ui.js`, `screens/` | The screens and what they do. `screens/formview.js` puts the drawings on the page and moves them; `screens/profile.js` is the choice of program |
| `charts.js`, `format.js` | The dashboard's charts and the words and numbers on screen |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and the Home Screen icons |
| `version.js` | The app version shown in Settings |
| `tests/`, `tools/` | Tests and development tools. Not used by the app |
| `CUES.md` | Every exercise's setup line and cues, laid out for review |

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

### Proper form, drawn

Every exercise has a drawing of how it moves: a jointed figure in the colour of the text, what it lifts in the colour of the theme, and what it stands on or pulls against in grey. It is shown beside the set-up line on the open exercise of a workout, in the exercise sheet of the Program tab, and beside an alternate before a swap.

When a drawing comes onto the screen it goes through the repetition three times and then rests at the start, so nothing moves for longer than it takes to show the lift. A tap plays it again. With Reduce Motion on, nothing moves at all: both ends of the repetition are shown in one still picture, the far end faint.

The drawings are original and are made in the app, with no pictures to download. `form.js` holds a figure with fixed bone lengths and, for each exercise, where the repetition starts and where it turns round: where the hips are, how far the back leans, and where the hands and feet are (the elbows and knees are worked out), or the angles of a limb outright. The figure is posed at any point between the two. Most lifts are seen from the side; raises, pull-ups and pulldowns from the front; the Pallof press from above. `tests/form.test.js` holds every one of them to the same rules through the whole movement: a hand never leaves its bar, a planted foot never slides, no bone stretches, nobody sinks into the floor, and a Smith bar only moves along its rail.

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

A phone follows one of two programs. Set-up asks which, straight after Get Started, and Settings, Profile changes it later.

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

## What the Progress tab shows

Four views, so that no one of them is long. Every chart has a tap tooltip and a table.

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

Unit tests: every worked example and rule of the calculation engine, both programs, the change from one to the other, the drawing of every exercise through its whole movement, a workout from start to finish, the stored document, the figures on the Progress tab, the themes (every one of them readable, light and dark), the wording, and checks on the files themselves (the offline file list is complete, every icon is there, the versions agree, every address is relative, nothing can call another site, the fonts are the phone's own, nothing personal is in the repository).

```
npm run test:ui
```

Drives the whole app in a browser set up like the phone: 402 by 874, device scale 3, touch. It goes through first-run setup with its choice of program, a full workout, the drawings (moving, at rest, and still for Reduce Motion), a change of program and back, the summary, the dashboard and a lift's own screen, a change of theme and of icon, resuming after a reload, backup and restore, dark mode, a notch and a Home indicator (on a tab and on a pushed screen), the strip left empty at the top of an app on an iPhone's Home Screen, working with the server gone, and installing an update. It fails on any request that leaves the app's own address, and on any control smaller than 44 by 44.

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

## Change the program or the cues

Edit `program.js`, then run `npm run cues` to rewrite `CUES.md`. A test fails while the two disagree.

A new exercise also needs its drawing in `form.js`: a test fails until it has one, and until the figure holds together through the movement. To look at the drawings while changing them, pose one with `formParts(id, u)` for `u` from 0 to 1.

The log stores each exercise by its id. Changing a name, a setup line or a cue is safe. Changing or removing an id leaves the old workouts in the log and on their summaries, but takes that exercise off the dashboard and starts its progression again under the new id.

## Data

One versioned JSON document in the phone's IndexedDB, written after every change, with the previous good copy kept beside it. `model.js` checks and migrates it; a backup is the same document as a file. The choice of theme and icon is part of it (`settings.appearance`), and so is the program the phone follows (`settings.profile`), so both travel with a backup. A new set-up starts with the weights of a pair of Bowflex SelectTech 552 dumbbells; a document from before that keeps whatever list it had. Removing the Home Screen icon removes the data, so the app asks for a backup after every fourth workout.
