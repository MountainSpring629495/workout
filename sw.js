/*
 * Service worker: makes the app work with no signal.
 *
 * On install it saves every file the app is made of. After that, every
 * request the app makes is answered from that saved copy, so nothing depends
 * on the network. A new version is downloaded in the background and waits
 * until the owner taps Update; it never takes over on its own, so a workout
 * in progress is never reloaded.
 *
 * VERSION must equal APP_VERSION in version.js. Change both with every
 * deploy: the change to this file is what tells the phone there is an update.
 */

const VERSION = '1.5.0';
const CACHE = `workout-tracker-${VERSION}`;
const CACHE_PREFIX = 'workout-tracker-';

/* Every file the app needs, relative to this file. tests/packaging.test.js checks the list. */
const ASSETS = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'analytics.js',
  'app.js',
  'charts.js',
  'engine.js',
  'exercises.js',
  'form.js',
  'format.js',
  'model.js',
  'program.js',
  'session.js',
  'storage.js',
  'themes.js',
  'ui.js',
  'version.js',
  'screens/appearance.js',
  'screens/builder.js',
  'screens/equipment.js',
  'screens/formview.js',
  'screens/library.js',
  'screens/lift.js',
  'screens/parts.js',
  'screens/profile.js',
  'screens/program.js',
  'screens/progress.js',
  'screens/settings.js',
  'screens/setup.js',
  'screens/summary.js',
  'screens/today.js',
  'screens/workout.js',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  // Every icon the owner can choose for the Home Screen (themes.js lists them).
  'icons/app-barbell-black.png',
  'icons/app-barbell-blue.png',
  'icons/app-barbell-gold.png',
  'icons/app-barbell-graphite.png',
  'icons/app-barbell-green.png',
  'icons/app-barbell-indigo.png',
  'icons/app-barbell-orange.png',
  'icons/app-barbell-pink.png',
  'icons/app-barbell-purple.png',
  'icons/app-barbell-red.png',
  'icons/app-barbell-teal.png',
  'icons/app-barbell-white.png',
  'icons/app-bars-black.png',
  'icons/app-bars-blue.png',
  'icons/app-bars-gold.png',
  'icons/app-bars-graphite.png',
  'icons/app-bars-green.png',
  'icons/app-bars-indigo.png',
  'icons/app-bars-orange.png',
  'icons/app-bars-pink.png',
  'icons/app-bars-purple.png',
  'icons/app-bars-red.png',
  'icons/app-bars-teal.png',
  'icons/app-bars-white.png',
  'icons/app-dumbbell-black.png',
  'icons/app-dumbbell-blue.png',
  'icons/app-dumbbell-gold.png',
  'icons/app-dumbbell-graphite.png',
  'icons/app-dumbbell-green.png',
  'icons/app-dumbbell-indigo.png',
  'icons/app-dumbbell-orange.png',
  'icons/app-dumbbell-pink.png',
  'icons/app-dumbbell-purple.png',
  'icons/app-dumbbell-red.png',
  'icons/app-dumbbell-teal.png',
  'icons/app-dumbbell-white.png',
  'icons/app-plate-black.png',
  'icons/app-plate-blue.png',
  'icons/app-plate-gold.png',
  'icons/app-plate-graphite.png',
  'icons/app-plate-green.png',
  'icons/app-plate-indigo.png',
  'icons/app-plate-orange.png',
  'icons/app-plate-pink.png',
  'icons/app-plate-purple.png',
  'icons/app-plate-red.png',
  'icons/app-plate-teal.png',
  'icons/app-plate-white.png',
];

/*
 * Save every file. Two things keep a new version from saving old files:
 * "reload" skips the browser's own cache, and the version in the address makes
 * each request one that no cache between here and the server has seen before.
 */
async function saveAll() {
  const existed = await caches.has(CACHE);
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(ASSETS.map(async (path) => {
      const response = await fetch(new Request(`${path}?v=${VERSION}`, { cache: 'reload' }));
      if (!response.ok) throw new Error(`${path} answered ${response.status}`);
      await cache.put(path, response);
    }));
    // A half-published deploy could still pair this worker with older files.
    // Refuse to install then; the phone tries again the next time it checks.
    const saved = await cache.match('version.js');
    if (!saved || !(await saved.text()).includes(`'${VERSION}'`)) throw new Error('The files saved are not this version');
  } catch (error) {
    // Leave nothing half-saved behind, unless the cache was there already and may be in use.
    if (!existed) await caches.delete(CACHE);
    throw error;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveAll());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // The app never asks another site for anything. If something did, it is not this worker's to answer.
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL('./', self.location.href).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Opening the app, by any address inside it, gives the saved page.
    const saved = request.mode === 'navigate'
      ? await cache.match('index.html')
      : await cache.match(request, { ignoreSearch: true });
    return saved || fetch(request);
  })());
});
