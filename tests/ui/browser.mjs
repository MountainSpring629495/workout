/**
 * A small driver for the browser tests.
 *
 * It uses a Chromium-family browser that is already on the computer, with a
 * throwaway profile, and drives it over the DevTools protocol. Nothing is
 * downloaded and nothing is installed. In order, it tries:
 *
 *   1. BROWSER_DEBUG_URL (for example http://127.0.0.1:9333): a browser that
 *      is already running with remote debugging. It is left running.
 *   2. Microsoft Edge or Chrome, started headless (BROWSER_PATH names another).
 *   3. On Windows, where neither can be started: the WebView2 runtime, the
 *      Edge engine that ships with Windows, hosted in a window that is never
 *      shown (see webview-host.ps1). UI_ENGINE=webview2 goes straight to it.
 *
 * This is the Chromium engine, not Safari's. It checks the app's behaviour and
 * layout; what only WebKit does is checked on the phone.
 *
 * The page is set up like the phone: 402 by 874 CSS pixels, device scale 3,
 * touch input. Taps are real touch events at the centre of the element, and a
 * tap waits until the element is on screen, still, and not covered.
 *
 * Every request made by the page and by its service worker is recorded, so a
 * test can fail on anything that leaves the origin.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PHONE = { width: 402, height: 874, scale: 3 };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Remove a throwaway profile. A browser lets go of its files a moment after it has gone, so keep trying for a while. */
async function removeFolder(path) {
  for (let i = 0; i < 20; i++) {
    try {
      await rm(path, { recursive: true, force: true });
      return;
    } catch {
      await sleep(300);
    }
  }
}

export function findBrowser() {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const candidates = [];
  if (process.platform === 'win32') {
    for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (!root) continue;
      candidates.push(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      candidates.push(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  return candidates.find((path) => existsSync(path)) || null;
}

/* One connection to the browser; messages for a page or worker carry its session id. */
class Connection {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.waiting = new Map();
    this.handlers = new Set();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const entry = this.waiting.get(message.id);
        if (!entry) return;
        this.waiting.delete(message.id);
        if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
        else entry.resolve(message.result);
        return;
      }
      for (const handler of this.handlers) handler(message);
    });
    socket.addEventListener('close', () => {
      for (const entry of this.waiting.values()) entry.reject(new Error(`${entry.method}: the browser connection closed`));
      this.waiting.clear();
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject, method });
      this.socket.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }

  on(handler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
}

/** Start an installed browser, headless, with a profile of its own. */
async function start() {
  const exe = findBrowser();
  if (!exe) throw new Error('No Edge or Chrome was found on this computer. Set BROWSER_PATH to one of them, or BROWSER_DEBUG_URL to one that is already running.');
  const profile = await mkdtemp(join(tmpdir(), 'workout-ui-'));
  const child = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--disable-features=Translate,OptimizationHints,MediaRouter', '--mute-audio', '--hide-scrollbars',
    `--window-size=${PHONE.width},${PHONE.height}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const endpoint = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`The browser did not start in time. ${text.slice(-300)}`)), 30000);
    child.stderr.setEncoding('utf8');
    const read = (chunk) => {
      text += chunk;
      const match = text.match(/DevTools listening on (ws:\/\/\S+)/);
      if (!match) return;
      clearTimeout(timer);
      child.stderr.off('data', read);
      child.stderr.resume();
      resolve(match[1]);
    };
    child.stderr.on('data', read);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`${exe} closed straight away (code ${code}) without opening a debugging port. ${text.slice(-300)}\nIf something on this computer takes over when that browser is started, set BROWSER_PATH to another one or BROWSER_DEBUG_URL to one that is already running.`));
    });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
  }).catch(async (error) => {
    if (child.exitCode == null) child.kill();
    await removeFolder(profile);
    throw error;
  });
  return { child, profile, endpoint, attach: false, stopFile: null, how: 'headless' };
}

/** The DevTools address of a browser that is already running with remote debugging. */
async function endpointOf(debugUrl) {
  let info;
  try {
    info = await (await fetch(new URL('/json/version', debugUrl))).json();
  } catch {
    throw new Error(`No browser answered at ${debugUrl}.`);
  }
  return info.webSocketDebuggerUrl;
}

/** A port nothing is using. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** A folder that holds the three WebView2 SDK files. Several installed programs carry them. */
function findWebViewSdk() {
  const need = ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'];
  const folders = [process.env.WEBVIEW2_SDK];
  for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
    if (root) folders.push(join(root, 'Microsoft Office', 'root', 'Office16', 'ADDINS', 'Microsoft Power Query for Excel Integrated', 'bin'));
  }
  return folders.find((folder) => folder && need.every((name) => existsSync(join(folder, name)))) || null;
}

/**
 * Windows only: host the WebView2 runtime in a window that is never shown.
 * Resolves with null where the SDK files it needs are not to be found.
 */
async function startWebView() {
  const sdk = findWebViewSdk();
  if (!sdk) return null;
  const profile = await mkdtemp(join(tmpdir(), 'workout-ui-'));
  const stopFile = join(profile, 'stop');
  const port = await freePort();
  const child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
    '-File', fileURLToPath(new URL('./webview-host.ps1', import.meta.url)),
    '-Port', String(port), '-UserData', join(profile, 'data'), '-StopFile', stopFile, '-Sdk', sdk, '-ParentId', String(process.pid),
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let errors = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { errors += chunk; });
  child.once('error', (error) => { errors += error.message; });

  let endpoint = null;
  for (let i = 0; i < 150 && !endpoint && child.exitCode == null; i++) {
    await sleep(200);
    endpoint = await endpointOf(`http://127.0.0.1:${port}`).catch(() => null);
  }
  if (!endpoint) {
    if (child.exitCode == null) child.kill();
    await removeFolder(profile);
    throw new Error(`The WebView2 host did not start. ${errors.trim().slice(-400)}`);
  }
  return { child, profile, endpoint, attach: true, stopFile, how: 'WebView2 runtime' };
}

/** Find a browser to drive, in the order given at the top of this file. */
async function openBrowser() {
  if (process.env.BROWSER_DEBUG_URL) {
    const endpoint = await endpointOf(process.env.BROWSER_DEBUG_URL);
    return { child: null, profile: null, endpoint, attach: true, stopFile: null, how: 'already running' };
  }
  let failure = null;
  if (process.env.UI_ENGINE !== 'webview2') {
    try { return await start(); } catch (error) { failure = error; }
  }
  if (process.platform === 'win32') {
    const hosted = await startWebView();
    if (hosted) return hosted;
  }
  throw failure || new Error('The WebView2 runtime could not be used here. Set WEBVIEW2_SDK to a folder that holds the WebView2 SDK files.');
}

/**
 * Start the browser. Resolves with { page, requests, problems, close, send, engine }.
 *   requests: every request seen, as { url, from, owner, page, failed }: `from` is the kind of
 *     thing that asked ("page", "service_worker"), `owner` its address, `page` true for the test page
 *   problems: uncaught errors, console errors and security-policy reports from the page
 *   engine: the browser that is being driven, for the report
 */
export async function launch() {
  const source = await openBrowser();
  const { child, profile, endpoint } = source;

  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error('Could not connect to the browser.')), { once: true });
  });
  const conn = new Connection(socket);

  const targets = new Map(); // session id -> { type, url, targetId }
  const attached = new Map(); // target id -> session id
  const requests = [];
  const byRequestId = new Map();
  const problems = [];
  let pageSession = null;

  conn.on((message) => {
    const { method, params, sessionId } = message;
    if (method === 'Target.attachedToTarget') {
      const info = params.targetInfo;
      targets.set(params.sessionId, { type: info.type, url: info.url, targetId: info.targetId });
      attached.set(info.targetId, params.sessionId);
      // Start recording before the page or worker runs a single line, then let it go.
      conn.send('Network.enable', {}, params.sessionId).catch(() => {});
      conn.send('Runtime.runIfWaitingForDebugger', {}, params.sessionId).catch(() => {});
      return;
    }
    if (method === 'Target.targetInfoChanged') {
      const session = attached.get(params.targetInfo.targetId);
      if (session && targets.has(session)) targets.get(session).url = params.targetInfo.url;
      return;
    }
    const target = targets.get(sessionId);
    if (!target) return;
    if (method === 'Network.requestWillBeSent') {
      const entry = { url: params.request.url, from: target.type, owner: target.url, page: sessionId === pageSession, failed: null };
      byRequestId.set(`${sessionId}:${params.requestId}`, entry);
      requests.push(entry);
    } else if (method === 'Network.loadingFailed') {
      const entry = byRequestId.get(`${sessionId}:${params.requestId}`);
      if (entry && !params.canceled) entry.failed = params.blockedReason || params.errorText || 'failed';
    } else if (sessionId === pageSession) {
      if (method === 'Runtime.exceptionThrown') {
        const detail = params.exceptionDetails;
        problems.push(`Uncaught: ${detail.exception?.description || detail.text}`);
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        problems.push(`console.error: ${params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        problems.push(`${params.entry.source}: ${params.entry.text}${params.entry.url ? ` (${params.entry.url})` : ''}`);
      }
    }
  });

  await conn.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  if (source.attach) {
    // An embedded browser cannot open a page, and one that was already running has its own: use the page that is there.
    const pageEntry = () => [...targets.entries()].find(([, target]) => target.type === 'page');
    for (let i = 0; i < 100 && !pageEntry(); i++) await sleep(50);
    pageSession = pageEntry() ? pageEntry()[0] : null;
  } else {
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    for (let i = 0; i < 100 && !attached.has(targetId); i++) await sleep(50);
    pageSession = attached.get(targetId);
  }
  if (!pageSession) throw new Error('The browser did not hand over a page.');

  const page = new Page(conn, pageSession);
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Log.enable');
  await page.send('DOM.enable');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: PHONE.width, height: PHONE.height, deviceScaleFactor: PHONE.scale, mobile: true,
    screenWidth: PHONE.width, screenHeight: PHONE.height,
  });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // Behave as the app in front, whatever else is on this computer's screen.
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  if (!source.attach) await page.send('Page.bringToFront').catch(() => {});

  const version = await conn.send('Browser.getVersion').catch(() => ({ product: 'unknown browser' }));
  const engine = `${version.product} (${source.how})`;

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    if (!child) {
      // Not ours to close: leave the browser as it was found, on an empty page.
      await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
      await page.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
      socket.close();
      return;
    }
    if (child.exitCode == null) {
      const exited = new Promise((done) => child.once('exit', done));
      if (source.stopFile) await writeFile(source.stopFile, '').catch(() => {});
      else await conn.send('Browser.close').catch(() => {});
      await Promise.race([exited, sleep(8000)]);
      if (child.exitCode == null) child.kill();
    }
    await removeFolder(profile);
  };
  // If the test run dies, do not leave the browser behind.
  process.once('exit', () => { if (!closed && child && child.exitCode == null) child.kill(); });

  /** A command for the browser as a whole, such as where downloads are saved. */
  const send = (method, params = {}) => conn.send(method, params);

  return { page, requests, problems, close, send, engine };
}

class Page {
  constructor(conn, sessionId) {
    this.conn = conn;
    this.sessionId = sessionId;
  }

  send(method, params = {}) {
    return this.conn.send(method, params, this.sessionId);
  }

  /** Run a function in the page and return its (JSON) result. Promises are awaited. */
  async evaluate(fn, ...args) {
    const expression = `(${fn})(...${JSON.stringify(args)})`;
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`In the page: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
    return result.value;
  }

  /** Wait until `fn` returns something truthy in the page, and return it. */
  async waitFor(fn, ...rest) {
    const tail = rest[rest.length - 1];
    const options = tail && typeof tail === 'object' && !Array.isArray(tail) && ('timeout' in tail || 'what' in tail) ? rest.pop() : {};
    const { timeout = 8000, what = fn.toString().replace(/\s+/g, ' ').slice(0, 140) } = options;
    const until = Date.now() + timeout;
    let last;
    for (;;) {
      try { last = await this.evaluate(fn, ...rest); } catch (error) { last = null; if (Date.now() > until) throw error; }
      if (last) return last;
      if (Date.now() > until) throw new Error(`Timed out waiting for: ${what}`);
      await sleep(40);
    }
  }

  async goto(url) {
    await this.evaluate(() => { window.__stale = true; }).catch(() => {});
    await this.send('Page.navigate', { url });
    await this.ready();
  }

  /** Reload, and wait until the new copy of the app has drawn itself. */
  async reload() {
    await this.evaluate(() => { window.__stale = true; });
    await this.send('Page.reload');
    await this.ready();
  }

  async ready() {
    await this.waitFor(() => !window.__stale && document.readyState === 'complete' && Boolean(document.getElementById('screen')) && Boolean(window.__app), { timeout: 15000, what: 'the app to start' });
  }

  /**
   * Tap the element: wait until it is there, has stopped moving, and is the
   * thing a finger would actually hit; then send a real touch.
   */
  async tap(selector, { timeout = 8000 } = {}) {
    const until = Date.now() + timeout;
    let previous = null;
    let state = null;
    for (;;) {
      state = await this.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return { missing: true };
        if (el.disabled) return { disabled: true };
        const scroller = el.closest('.sheet') ? null : el.closest('main');
        let box = el.getBoundingClientRect();
        if (scroller) {
          const frame = scroller.getBoundingClientRect();
          const bar = scroller.querySelector('.navbar');
          const top = frame.top + (bar ? bar.offsetHeight : 0);
          if (box.top < top + 4 || box.bottom > frame.bottom - 4) {
            el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            box = el.getBoundingClientRect();
          }
        }
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const hit = document.elementFromPoint(x, y);
        const ok = Boolean(hit) && (hit === el || el.contains(hit));
        return { x, y, width: box.width, height: box.height, ok, covered: ok ? null : (hit ? `${hit.tagName.toLowerCase()}.${hit.getAttribute('class') || ''}` : 'nothing') };
      }, selector);
      const still = previous && state.ok && Math.abs(previous.x - state.x) < 0.5 && Math.abs(previous.y - state.y) < 0.5;
      if (still) break;
      if (Date.now() > until) {
        const why = state.missing ? 'it is not on the page' : state.disabled ? 'it is disabled' : state.ok ? 'it keeps moving' : `it is covered by ${state.covered}`;
        throw new Error(`Cannot tap ${selector}: ${why}`);
      }
      previous = state.ok ? state : null;
      await sleep(50);
    }
    const point = { x: Math.round(state.x), y: Math.round(state.y) };
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return state;
  }

  /** Tap at a point inside the element, given as fractions of its width and height. */
  async tapAt(selector, fx = 0.5, fy = 0.5) {
    const point = await this.waitFor((sel, px, py) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      return { x: Math.round(box.left + box.width * px), y: Math.round(box.top + box.height * py) };
    }, selector, fx, fy);
    await sleep(80);
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  /** Type into the focused field, the way the keypad does. */
  async type(text) {
    await this.send('Input.insertText', { text });
  }

  async press(key) {
    const codes = { Enter: 13, Escape: 27, Tab: 9 };
    const base = { key, code: key, windowsVirtualKeyCode: codes[key], nativeVirtualKeyCode: codes[key] };
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: key === 'Enter' ? '\r' : undefined });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }

  /**
   * Tap a control that opens the file picker, and pick `paths` in it. Fails
   * when the tap does not open a picker, so the control itself is tested.
   */
  async chooseFiles(selector, paths) {
    await this.send('Page.setInterceptFileChooserDialog', { enabled: true });
    let stop = () => {};
    const opened = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Tapping ${selector} did not open a file picker`)), 6000);
      stop = this.conn.on((message) => {
        if (message.sessionId !== this.sessionId || message.method !== 'Page.fileChooserOpened') return;
        clearTimeout(timer);
        resolve(message.params);
      });
    });
    try {
      await this.tap(selector);
      const { backendNodeId } = await opened;
      await this.send('DOM.setFileInputFiles', { files: paths, backendNodeId });
    } finally {
      stop();
      await this.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
    }
  }

  /** The text of the first match as it reads on screen (SVG text has no innerText). */
  async text(selector) {
    return this.evaluate((sel) => { const el = document.querySelector(sel); return el ? (el.innerText ?? el.textContent) : null; }, selector);
  }

  async count(selector) {
    return this.evaluate((sel) => document.querySelectorAll(sel).length, selector);
  }

  /** `reduce`: true for Reduce Motion on. `scheme`: 'light' or 'dark'. */
  async media({ reduce = false, scheme = 'light' } = {}) {
    await this.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' },
        { name: 'prefers-color-scheme', value: scheme },
      ],
    });
  }

  /** Pretend the screen has a notch and a home indicator, where the browser can. Returns false where it cannot. */
  async safeArea(insets) {
    try {
      await this.send('Emulation.setSafeAreaInsetsOverride', { insets });
      return true;
    } catch {
      return false;
    }
  }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', {
      format: 'png', clip: { x: 0, y: 0, width: PHONE.width, height: PHONE.height, scale: 1 },
    });
    await writeFile(file, Buffer.from(data, 'base64'));
  }
}
