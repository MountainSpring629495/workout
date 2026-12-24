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

const VERSION = '1.0.1';
const CACHE = `workout-tracker-${VERSION}`;
const CACHE_PREFIX = 'workout-tracker-';

/* Every file the app needs, relative to this file. tests/packaging.test.js checks the list. */
const ASSETS = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'app.js',
  'charts.js',
  'engine.js',
  'format.js',
  'model.js',
  'program.js',
  'session.js',
  'storage.js',
  'ui.js',
  'version.js',
  'screens/equipment.js',
  'screens/parts.js',
  'screens/program.js',
  'screens/progress.js',
  'screens/settings.js',
  'screens/setup.js',
  'screens/summary.js',
  'screens/today.js',
  'screens/workout.js',
  'icons/icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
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
