/**
 * What the browser tests do to a page, whichever engine draws it: wait for
 * something, tap the way a finger does, read what is on screen.
 *
 * browser.mjs (the Chromium engine) and webkit.mjs (the WebKit engine) each
 * add the two things that differ: how a script is run in the page, and how a
 * point on it is touched.
 */

/** The phone the app is drawn for: CSS pixels, and device pixels per CSS pixel. */
export const PHONE = { width: 402, height: 874, scale: 3 };

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export class PhonePage {
  /** Run a function in the page and return its (JSON) result. Promises are awaited. */
  async evaluate() {
    throw new Error('evaluate() is for the engine\u2019s own page to provide');
  }

  /** One finger down and up at a point of the page, given in CSS pixels. */
  async touch() {
    throw new Error('touch() is for the engine\u2019s own page to provide');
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

  /** Wait until the app has drawn itself, in a page that is not the one that was left. */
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
      state = await this.evaluate(async (sel) => {
        // Note when anything last scrolled. While the app is scrolling of its own accord (it brings the
        // open exercise to the top, smoothly), the element is neither measured nor moved: doing either
        // then would put the finger where the element was, not where it ends up.
        if (!window.__scrollWatch) {
          window.__scrollWatch = true;
          window.__scrolledAt = performance.now();
          document.addEventListener('scroll', () => { window.__scrolledAt = performance.now(); }, true);
        }
        // Let the browser draw two frames first. A browser with no window to draw in may leave an
        // animation where it was until something makes it draw, and a touch does: measured without
        // this, a sheet sliding up can look still halfway, and the finger lands where it no longer is.
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
        const el = document.querySelector(sel);
        if (!el) return { missing: true };
        if (el.disabled) return { disabled: true };
        // Anything still animating that carries the element with it: a sheet sliding up, a screen sliding in.
        const moving = document.getAnimations().some((a) => a.playState === 'running'
          && a.effect && a.effect.getComputedTiming().iterations !== Infinity
          && a.effect.target && a.effect.target !== el && a.effect.target.contains(el));
        if (moving) return { animating: true };
        // What is in a sheet, or in the bar that floats over the top of a screen, does not scroll with the screen.
        const scroller = el.closest('.sheet, .navbar') ? null : el.closest('main');
        if (scroller && performance.now() - window.__scrolledAt < 200) return { scrolling: true };
        let box = el.getBoundingClientRect();
        let scrolled = false;
        if (scroller) {
          // The part of the scrolling area a finger can reach: below the bar that floats at its top, and above whatever floats at its bottom.
          const frame = scroller.getBoundingClientRect();
          const bar = document.querySelector('.navbar');
          const floating = document.getElementById('dock')?.firstElementChild;
          const top = bar ? Math.max(frame.top, bar.getBoundingClientRect().bottom) : frame.top;
          const bottom = floating ? Math.min(frame.bottom, floating.getBoundingClientRect().top) : frame.bottom;
          if (box.top < top + 4 || box.bottom > bottom - 4) {
            el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            box = el.getBoundingClientRect();
            scrolled = true;
          }
        }
        // A row that slides sideways (the days of a program, the muscle groups of the library) is slid until the element is in it.
        const row = el.closest('.daytabs, .filters');
        if (row) {
          const frame = row.getBoundingClientRect();
          if (box.left < frame.left + 4 || box.right > frame.right - 4) {
            el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
            box = el.getBoundingClientRect();
            scrolled = true;
          }
        }
        // A sheet taller than the screen scrolls in itself. What is below its fold is brought up, as a finger would bring it.
        const sheet = el.closest('.sheet');
        if (sheet) {
          const frame = sheet.getBoundingClientRect();
          if (box.top < frame.top + 4 || box.bottom > frame.bottom - 4) {
            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
            box = el.getBoundingClientRect();
            scrolled = true;
          }
        }
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const hit = document.elementFromPoint(x, y);
        const ok = Boolean(hit) && (hit === el || el.contains(hit));
        return { x, y, width: box.width, height: box.height, ok, scrolled, covered: ok ? null : (hit ? `${hit.tagName.toLowerCase()}.${hit.getAttribute('class') || ''}` : 'nothing') };
      }, selector);
      // A look that had to scroll the element into reach proves nothing about it being still: the
      // app may be scrolling of its own accord, and it would be put back in the same place every time.
      const still = previous && state.ok && !state.scrolled && Math.abs(previous.x - state.x) < 0.5 && Math.abs(previous.y - state.y) < 0.5;
      if (still) break;
      if (Date.now() > until) {
        const why = state.missing ? 'it is not on the page' : state.disabled ? 'it is disabled' : state.scrolling ? 'the screen keeps scrolling' : state.animating ? 'what holds it keeps animating' : state.ok ? 'it keeps moving' : `it is covered by ${state.covered}`;
        throw new Error(`Cannot tap ${selector}: ${why}`);
      }
      previous = state.ok ? state : null;
      await sleep(50);
    }
    await this.touch({ x: Math.round(state.x), y: Math.round(state.y) });
    return state;
  }

  /** Tap at a point inside the element, given as fractions of its width and height. */
  async tapAt(selector, fx = 0.5, fy = 0.5) {
    const point = await this.waitFor((sel, px, py) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      // A screen that is still sliding in carries the element with it: the finger waits until it has arrived.
      const moving = document.getAnimations().some((a) => a.playState === 'running'
        && a.effect && a.effect.getComputedTiming().iterations !== Infinity
        && a.effect.target && a.effect.target !== el && a.effect.target.contains(el));
      if (moving) return null;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      return { x: Math.round(box.left + box.width * px), y: Math.round(box.top + box.height * py) };
    }, selector, fx, fy);
    await sleep(80);
    await this.touch(point);
  }

  /** The text of the first match as it reads on screen (SVG text has no innerText). */
  async text(selector) {
    return this.evaluate((sel) => { const el = document.querySelector(sel); return el ? (el.innerText ?? el.textContent) : null; }, selector);
  }

  async count(selector) {
    return this.evaluate((sel) => document.querySelectorAll(sel).length, selector);
  }
}
