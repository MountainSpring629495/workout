# Workout tracker

An offline workout tracker that runs as a Home Screen web app on an iPhone. It prescribes a fixed four-day program, records every set, decides when to add weight, and shows progress after each workout and on a dashboard.

Everything happens on the phone. There is no account, no server and no analytics, and the app makes no request to any other site: the page's Content Security Policy allows only its own address, and the tests fail if anything tries.

**This repository is public and holds only the app. The training log lives in the phone's storage and must never be added here.** A backup exported from the app is a training log. `.gitignore` leaves out files named like one, and a test fails if one turns up.

## How it is built

Plain HTML, CSS and JavaScript modules. No build step and no run-time dependencies, so the files in this repository are exactly the files the phone runs.

| File | What it holds |
|---|---|
| `index.html`, `styles.css` | The page and its styles |
| `engine.js` | The calculation rules: loadable weights, progression, warm-ups, records, weeks and streaks. No screen, storage or clock |
| `program.js` | The four days, their exercises, setup lines and technique cues |
| `model.js`, `storage.js` | The stored document, its checks and migrations, and reading and writing it on the phone |
| `session.js` | A workout in progress: sets, rest timer, swaps, finishing |
| `app.js`, `ui.js`, `screens/` | The screens and what they do |
| `charts.js`, `format.js` | The dashboard's charts and the words and numbers on screen |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and the Home Screen icon |
| `version.js` | The app version shown in Settings |
| `tests/`, `tools/` | Tests and development tools. Not used by the app |
| `CUES.md` | Every exercise's setup line and cues, laid out for review |

## How it looks

The app follows the phone's appearance, with nothing to set in the app. It is light or dark as the phone is, and with the phone's Appearance on Automatic it changes at sunset and sunrise with everything else, also while it is open.

The design follows the phone's own apps, and its rule is restraint:

- **Type.** The system face in the phone's own text sizes (34, 28, 22, 20, 17, 15, 13 and 12), in three weights, with figures in the rounded system face. Buttons, titles and labels are in title case; sentences are sentences.
- **Colour.** One accent, kept for the main action, what is selected, what is done, and the data in a chart. Everything else is neutral.
- **Shape.** Flat cards on a grouped background, capsules for controls, circles for marks.
- **Depth.** Only what floats over the content is glass: the bar at the top, the tab bar, sheets and the rest timer. Nothing else has a shadow.
- **Icons.** One family of original drawings in `ui.js`: line drawings for what you tap to do something, solid shapes for the four tabs and for marks such as a record.

A tab has its title in large type at the top of the page; once that has scrolled away, the bar shows it small. In a workout, every set has its two steppers and its button, and the set to do next is the one that stands out. Reduce Transparency, Increase Contrast and Reduce Motion are respected.

Nothing uses `position: fixed` (a test forbids it), and nothing sticks to the top of the area that scrolls either: the bars are laid over one frame the height of the screen. A bar that sticks keeps inside the padding of the area it scrolls in, and that padding is the status area, so on a phone with a notch it would sit that much too low.

The icon is one of six original drawings kept in `tools/make-icons.mjs`: green (the one in use), black, white, ember, ocean and graphite. Each is one bold glyph on a tile that runs from a lighter shade at the top to a deeper one at the bottom, as the phone's own icons are. `node tools/make-icons.mjs black` writes another one into `icons/`, and `node tools/make-icons.mjs --all <folder>` writes all six as SVG files to compare. The tool draws them with the browser the tests use.

The phone takes the Home Screen icon at the moment the app is added to the Home Screen. A new icon therefore shows only after the app is removed from the Home Screen and added again, and removing it removes its data: export a backup first and restore it afterwards.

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

Unit tests: every worked example and rule of the calculation engine, the program, a workout from start to finish, the stored document, the wording, and checks on the files themselves (the offline file list is complete, the versions agree, every address is relative, nothing can call another site, nothing personal is in the repository).

```
npm run test:ui
```

Drives the whole app in a browser set up like the phone: 402 by 874, device scale 3, touch. It goes through first-run setup, a full workout, the summary, the dashboard, resuming after a reload, backup and restore, dark mode, a notch and a Home indicator (on a tab and on a pushed screen), working with the server gone, and installing an update. It fails on any request that leaves the app's own address, and on any control smaller than 44 by 44.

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

**What these tests do not cover.** Playwright's WebKit is the engine, not Safari on an iPhone. It has no Home Screen, no notch (the step that checks the layout under one runs on Chromium only), no share sheet, no keypad and no sound, and it cannot show what the service worker asks the network for (the Chromium run can). The test that counts is still the one on the phone:

1. Install from Safari, and leave "Open as Web App" on.
2. Switch on airplane mode and open the app from the Home Screen.
3. Complete a workout.
4. Close the app in the middle of a workout and open it again.
5. Export a backup.
6. Look at the tab bar and the status area in light and in dark.
7. In Settings, under "On This Phone", check that Storage reads "Protected" and note what Screen reads. The app is drawn for 402 by 874.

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

The log stores each exercise by its id. Changing a name, a setup line or a cue is safe. Changing or removing an id leaves the old workouts in the log and on their summaries, but takes that exercise off the dashboard and starts its progression again under the new id.

## Data

One versioned JSON document in the phone's IndexedDB, written after every change, with the previous good copy kept beside it. `model.js` checks and migrates it; a backup is the same document as a file. Removing the Home Screen icon removes the data, so the app asks for a backup after every fourth workout.
