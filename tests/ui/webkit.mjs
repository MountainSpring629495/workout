/**
 * The browser tests on WebKit, the engine that Safari and every browser on an
 * iPhone use. It gives the tests the same phone-sized page as browser.mjs
 * does on Chromium, so the same steps run on both.
 *
 * WebKit is not on this computer by itself. It is driven through Playwright,
 * a development-only dependency, and both are downloaded once:
 *
 *   npm install
 *   npx playwright-core install webkit
 *
 * This is WebKit's own JavaScript, layout, storage and service worker code. It
 * is not Safari on an iPhone: there is no Home Screen, no notch, no share
 * sheet and no keypad, and the build has no sound. Those stay with the phone.
 *
 * What it cannot watch: a request the service worker makes by itself. The
 * page's own requests are recorded, as on Chromium.
 */

import { join } from 'node:path';
import { PHONE, PhonePage } from './phone-page.mjs';

export { PHONE };

const SETUP = 'Run "npm install", then "npx playwright-core install webkit".';

class Page extends PhonePage {
  constructor(tab) {
    super();
    this.tab = tab;
    this.shooting = 0;
  }

  /** Chromium takes debugging commands; this engine does not. */
  send(method) {
    return Promise.reject(new Error(`${method} is a Chromium command, and this is WebKit`));
  }

  /** Run a function in the page and return its (JSON) result. Promises are awaited. */
  async evaluate(fn, ...args) {
    try {
      return await this.tab.evaluate(`(${fn})(...${JSON.stringify(args)})`);
    } catch (error) {
      throw new Error(`In the page: ${String(error && error.message || error).split('\n')[0]}`);
    }
  }

  /** One finger down and up. */
  async touch(point) {
    await this.tab.touchscreen.tap(point.x, point.y);
  }

  async goto(url) {
    await this.evaluate(() => { window.__stale = true; }).catch(() => {});
    await this.tab.goto(url, { waitUntil: 'commit' });
    await this.ready();
  }

  /** Reload, and wait until the new copy of the app has drawn itself. */
  async reload() {
    await this.evaluate(() => { window.__stale = true; });
    await this.tab.reload({ waitUntil: 'commit' });
    await this.ready();
  }

  /** Type into the focused field, the way the keypad does. */
  async type(text) {
    await this.tab.keyboard.insertText(text);
  }

  async press(key) {
    await this.tab.keyboard.press(key);
  }

  /**
   * Tap a control that opens the file picker, and pick `paths` in it. Fails
   * when the tap does not open a picker, so the control itself is tested.
   */
  async chooseFiles(selector, paths) {
    const opened = this.tab.waitForEvent('filechooser', { timeout: 6000 }).catch(() => null);
    await this.tap(selector);
    const chooser = await opened;
    if (!chooser) throw new Error(`Tapping ${selector} did not open a file picker`);
    await chooser.setFiles(paths);
  }

  /** `reduce`: true for Reduce Motion on. `scheme`: 'light' or 'dark'. */
  async media({ reduce = false, scheme = 'light' } = {}) {
    await this.tab.emulateMedia({ colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  }

  /** This engine cannot pretend to have a notch and a home indicator. */
  async safeArea() {
    return false;
  }

  /**
   * To take a picture, Playwright adds a stylesheet of its own to the page. The
   * app's Content Security Policy refuses it, as it should, and the page says
   * so. `shooting` marks the moments when that one message is Playwright's
   * doing and not the app's.
   */
  async screenshot(file) {
    this.shooting += 1;
    try {
      await this.tab.screenshot({ path: file, clip: { x: 0, y: 0, width: PHONE.width, height: PHONE.height }, scale: 'css' });
    } finally {
      setTimeout(() => { this.shooting -= 1; }, 500);
    }
  }
}

/**
 * Start WebKit and open one page set up like the phone. Returns the same
 * things as browser.mjs: the page, the requests it made, the errors it
 * reported, and a way to close everything.
 */
export async function launch() {
  let playwright;
  try {
    playwright = await import('playwright-core');
  } catch {
    throw new Error(`Playwright is not installed. ${SETUP}`);
  }

  let browser;
  try {
    browser = await playwright.webkit.launch({ headless: true });
  } catch (error) {
    throw new Error(`WebKit did not start. If it has not been downloaded yet: ${SETUP}\n${String(error && error.message || error).split('\n')[0]}`);
  }

  // A context is a browser profile of its own, empty and thrown away at the end.
  const context = await browser.newContext({
    viewport: { width: PHONE.width, height: PHONE.height },
    deviceScaleFactor: PHONE.scale,
    isMobile: true,
    hasTouch: true,
    userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${browser.version()} Mobile/15E148 Safari/604.1`,
    acceptDownloads: true,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  });
  const tab = await context.newPage();
  const page = new Page(tab);

  const requests = [];
  const problems = [];
  const byRequest = new Map();
  context.on('request', (request) => {
    const entry = { url: request.url(), from: 'page', owner: tab.url(), page: true, failed: null };
    byRequest.set(request, entry);
    requests.push(entry);
  });
  context.on('requestfailed', (request) => {
    const entry = byRequest.get(request);
    const reason = request.failure()?.errorText || 'failed';
    // Leaving a page cancels what it was still loading; that is not a failure.
    if (entry && !/cancel/i.test(reason)) entry.failed = reason;
  });
  tab.on('pageerror', (error) => problems.push(`Uncaught: ${error.message}`));
  tab.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (page.shooting > 0 && /Refused to apply a stylesheet/.test(message.text())) return;
    const at = message.location()?.url;
    problems.push(`console.error: ${message.text()}${at ? ` (${at})` : ''}`);
  });

  let downloads = null;
  tab.on('download', (download) => {
    if (downloads) download.saveAs(join(downloads, download.suggestedFilename())).catch(() => {});
  });

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await browser.close().catch(() => {});
  };

  return {
    page,
    requests,
    problems,
    close,
    send: (method) => Promise.reject(new Error(`${method} is a Chromium command, and this is WebKit`)),
    engine: `WebKit ${browser.version()} (Playwright's build)`,
    /** Nothing to forget: the profile is new. */
    forget: async () => {},
    /** The folder a file the app offers to save is written to. */
    saveDownloadsTo: async (folder) => { downloads = folder; },
    // seesWorkers: this engine does not report the service worker's own requests.
    seesWorkers: false,
  };
}
