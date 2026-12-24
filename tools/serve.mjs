/**
 * A small static server for looking at the app on this computer and for the
 * browser tests. It is a development tool and is not part of the deployed app.
 *
 *   node tools/serve.mjs [--port 4173] [--base /workout/] [--offline] [--lan]
 *
 * --base serves the app under a sub-path, the way GitHub Pages serves a
 * project site, so a URL that is not relative fails here before it fails there.
 * --offline serves the real service worker. Without it the worker is replaced
 * by one that clears itself away, so an edited file always shows on reload.
 * --lan also answers other devices on the same network, for a first look on
 * the phone before the app is published. Without it the server listens on
 * this computer only.
 */

import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
};

/* Only the app's own files are served, never the tests, the tools or anything hidden. */
const HIDDEN = /^(tests|tools|node_modules)(\/|$)|(^|\/)\.|^package(-lock)?\.json$|\.md$/;

/* Stands in for sw.js while developing: removes any saved copy of the app and then itself. */
const NO_WORKER = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
})()));
`;

/**
 * Start the server. `files` maps a served path to contents that replace the
 * file on disk; the browser tests use it to publish a "new version".
 * Resolves with { server, port, url, stop }.
 */
export function startServer({ port = 4173, base = '/', offline = false, files = {}, lan = false } = {}) {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const server = createServer(async (req, res) => {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(body);
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      let path = decodeURIComponent(url.pathname);
      if (prefix !== '/' && (path === '/' || path === prefix.slice(0, -1))) { send(302, '', { Location: prefix }); return; }
      if (!path.startsWith(prefix)) { send(404, 'Not found'); return; }
      path = path.slice(prefix.length);
      if (path === '' || path.endsWith('/')) path += 'index.html';
      if (HIDDEN.test(path)) { send(404, 'Not found'); return; }
      if (Object.hasOwn(files, path)) { send(200, files[path], { 'Content-Type': TYPES[extname(path).toLowerCase()] || 'application/octet-stream' }); return; }
      if (path === 'sw.js' && !offline) { send(200, NO_WORKER, { 'Content-Type': TYPES['.js'] }); return; }
      const file = normalize(join(ROOT, path));
      if (file !== ROOT && !file.startsWith(ROOT + sep)) { send(403, 'Forbidden'); return; }
      const info = await stat(file).catch(() => null);
      if (!info || !info.isFile()) { send(404, 'Not found'); return; }
      const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
      if (req.method === 'HEAD') { send(200, '', { 'Content-Type': type, 'Content-Length': info.size }); return; }
      send(200, await readFile(file), { 'Content-Type': type });
    } catch {
      send(500, 'Server error');
    }
  });
  /* Stop at once, dropping open connections, so "the server is gone" is true straight away. */
  const stop = () => new Promise((done) => {
    server.close(() => done());
    server.closeAllConnections();
  });
  return new Promise((ready, fail) => {
    server.once('error', fail);
    server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => ready({ server, stop, port: server.address().port, url: `http://127.0.0.1:${server.address().port}${prefix}` }));
  });
}

/** This computer's addresses on the networks it is joined to. */
export function lanAddresses() {
  return Object.values(networkInterfaces()).flat()
    .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
  };
  const offline = process.argv.includes('--offline');
  const lan = process.argv.includes('--lan');
  const { url, port } = await startServer({ port: Number(arg('port', 4173)), base: arg('base', '/'), offline, lan });
  console.log(`Workout tracker is at ${url.replace('127.0.0.1', 'localhost')}${offline ? ' (with the real service worker)' : ''}`);
  if (lan) {
    const path = new URL(url).pathname;
    const addresses = lanAddresses();
    console.log(addresses.length ? 'On a phone on the same Wi-Fi, open:' : 'This computer is not on a network, so a phone cannot reach it.');
    for (const address of addresses) console.log(`  http://${address}:${port}${path}`);
    console.log('This is a preview. Over plain http the phone cannot save the app for offline use,');
    console.log('and what you log in it stays in the preview: export a backup to take it with you.');
    console.log('Press Ctrl+C to stop.');
  }
}
