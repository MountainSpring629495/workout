/**
 * Charts, drawn as inline SVG with no chart library.
 *
 * House rules: one scale per chart, hairline gridlines, labels in text
 * colours and never in the series colour, a tap tooltip, and a table view for
 * every chart. Colours come from CSS classes, so both themes are covered and
 * no inline styles are needed.
 *
 * Tap handlers look their elements up from the event, because the tree they
 * were built with is not the one on screen after an in-place update.
 */

import { h, s, icon } from './ui.js';

const round1 = (n) => Math.round(n * 10) / 10;

/** A tidy axis: round tick values that cover [min, max]. */
export function niceScale(min, max, target = 4) {
  let lo = min;
  let hi = max;
  if (lo === hi) {
    const pad = Math.max(1, Math.abs(lo) * 0.1);
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((candidate) => candidate >= raw - 1e-9);
  const start = Math.floor(lo / step + 1e-9) * step;
  const end = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo: start, hi: end, step, ticks };
}

/**
 * Show the tooltip just above the point (x, y), kept inside the chart's width.
 * With `flip`, it drops below the point when there is no room above.
 */
function showTip(root, { x, y, strong, text, flip = true }) {
  for (const other of document.querySelectorAll('.chart.has-tip')) {
    if (other !== root) other.classList.remove('has-tip');
  }
  const tip = root.querySelector('.tip');
  tip.replaceChildren(h('strong', null, strong), h('span', null, text));
  root.classList.add('has-tip');
  const half = tip.offsetWidth / 2;
  const height = tip.offsetHeight;
  const left = Math.max(half, Math.min(root.clientWidth - half, x));
  // The tip is drawn upward from `top`, so `top` is where its lower edge sits.
  let top = y - 10;
  if (flip && top - height < -44) top = y + 16 + height;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

/**
 * Single-series line. Only the latest point is labelled.
 * points: [{ t (ms), value, valueText, detail }], oldest first.
 */
export function lineChart({ points, width, describe, height = 196 }) {
  const m = { top: 16, right: 50, bottom: 28, left: 38 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const values = points.map((p) => p.value);
  const scale = niceScale(Math.min(...values), Math.max(...values), 3);
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const xOf = (t) => (t1 === t0 ? m.left + iw / 2 : m.left + ((t - t0) / (t1 - t0)) * iw);
  const yOf = (v) => m.top + ih - ((v - scale.lo) / (scale.hi - scale.lo)) * ih;
  const xy = points.map((p) => [round1(xOf(p.t)), round1(yOf(p.value))]);
  const last = xy[xy.length - 1];
  const lastPoint = points[points.length - 1];

  const pick = (event) => {
    const svg = event.currentTarget;
    const box = svg.getBoundingClientRect();
    const ratio = box.width / width;
    const px = (event.clientX - box.left) / ratio;
    let best = 0;
    for (let i = 1; i < xy.length; i++) if (Math.abs(xy[i][0] - px) < Math.abs(xy[best][0] - px)) best = i;
    const [x, y] = xy[best];
    const cross = svg.querySelector('.crosshair');
    cross.setAttribute('x1', x);
    cross.setAttribute('x2', x);
    const dot = svg.querySelector('.pick-dot');
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    showTip(svg.parentNode, { x: x * ratio, y: y * ratio, strong: points[best].valueText, text: points[best].detail });
  };

  const svg = s('svg', {
    class: 'plot', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': describe,
    onpointerdown: pick,
    onpointermove: (event) => { if (event.pointerType !== 'mouse' || event.buttons) pick(event); },
  },
  scale.ticks.map((tick) => [
    s('line', { class: 'grid-line', x1: m.left, x2: m.left + iw, y1: round1(yOf(tick)), y2: round1(yOf(tick)) }),
    s('text', { class: 'axis-text', x: m.left - 8, y: round1(yOf(tick)) + 4, 'text-anchor': 'end' }, String(tick)),
  ]),
  points.length > 1
    ? [
      s('text', { class: 'axis-text', x: m.left, y: height - 8, 'text-anchor': 'start' }, points[0].dateText),
      s('text', { class: 'axis-text', x: m.left + iw, y: height - 8, 'text-anchor': 'end' }, lastPoint.dateText),
    ]
    : s('text', { class: 'axis-text', x: m.left + iw / 2, y: height - 8, 'text-anchor': 'middle' }, lastPoint.dateText),
  s('line', { class: 'crosshair', x1: 0, x2: 0, y1: m.top, y2: m.top + ih }),
  // The line is drawn in when it first appears: its length is called 1, so the styles need not know it.
  points.length > 1 ? s('path', { class: 'series-line', pathLength: '1', d: `M${xy.map((p) => p.join(' ')).join('L')}` }) : null,
  s('circle', { class: 'series-dot', cx: last[0], cy: last[1], r: 5 }),
  s('text', { class: 'end-label', x: last[0] + 10, y: last[1] + 4.5 }, lastPoint.shortText),
  s('circle', { class: 'series-dot pick-dot', cx: 0, cy: 0, r: 5 }));

  return h('div', { class: 'chart chart-line' }, svg, h('div', { class: 'tip', role: 'status' }));
}

/** A horizontal bar with a square start and a rounded data end. */
function barPath(x, y, w, hgt) {
  const r = Math.min(4, w / 2, hgt / 2);
  return `M${x} ${y}h${round1(w - r)}a${r} ${r} 0 0 1 ${r} ${r}v${round1(hgt - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${round1(-(w - r))}z`;
}

/**
 * Horizontal bars in one colour. A paler track behind each bar shows the
 * planned amount, and the value sits at the end: "4 of 12".
 * rows: [{ label, value, planned, detail }]
 */
export function barChart({ rows, width, describe }) {
  const rowH = 44; // each row is a touch target
  const barH = 12;
  const valueSpace = 64;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.value, r.planned || 0)));
  const scale = (width - valueSpace) / max;
  const height = rows.length * rowH;

  const pick = (index) => (event) => {
    const svg = event.currentTarget.ownerSVGElement;
    const ratio = svg.getBoundingClientRect().width / width;
    const row = rows[index];
    const end = Math.max(row.value, row.planned || 0) * scale;
    showTip(svg.parentNode, { x: (end / 2) * ratio, y: (index * rowH + 8) * ratio, strong: row.detail, text: row.label, flip: false });
  };

  const svg = s('svg', { class: 'plot', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': describe },
    rows.map((row, i) => {
      const y = i * rowH;
      const plannedW = round1((row.planned || 0) * scale);
      const valueW = round1(row.value * scale);
      return s('g', { class: 'bar-row' },
        s('text', { class: 'bar-label', x: 0, y: y + 13 }, row.label),
        plannedW > 0 ? s('path', { class: 'bar-track', d: barPath(0, y + 21, plannedW, barH) }) : null,
        valueW > 0 ? s('path', { class: 'bar-fill', d: barPath(0, y + 21, valueW, barH) }) : null,
        s('text', { class: 'bar-value', x: Math.max(plannedW, valueW) + 8, y: y + 31.5 },
          s('tspan', { class: 'bar-value-num' }, String(row.value)),
          row.planned ? s('tspan', { class: 'bar-value-of' }, ` of ${row.planned}`) : null),
        s('rect', { class: 'hit', x: 0, y, width, height: rowH, onpointerdown: pick(i) }));
    }));

  return h('div', { class: 'chart chart-bars' }, svg, h('div', { class: 'tip', role: 'status' }));
}

/** How full a week was, from 0 (nothing) to 4 (every session of the program), whatever the number of sessions that is. */
export function weekLevel(count, target) {
  if (!(count > 0)) return 0;
  if (count >= target) return 4;
  return Math.max(1, Math.min(3, Math.round((count / target) * 4)));
}

/**
 * One cell per week, filled by the sessions completed. One hue, stepped from
 * light to dark. weeks: [{ count, label, detail }], oldest first.
 */
export function weekStrip({ weeks, width, target, describe }) {
  const gap = 4;
  const size = round1(Math.min(30, (width - gap * (weeks.length - 1)) / weeks.length));
  const height = size + 24;
  const pitch = size + gap;

  // The cells are too narrow to be targets of their own, so the whole strip is
  // one: a tap picks the week under the finger and a slide moves along the weeks.
  const pick = (event) => {
    const svg = event.currentTarget;
    const box = svg.getBoundingClientRect();
    const ratio = box.width / width;
    const px = (event.clientX - box.left) / ratio;
    const index = Math.max(0, Math.min(weeks.length - 1, Math.floor((px + gap / 2) / pitch)));
    svg.querySelectorAll('.wk').forEach((cell, i) => cell.classList.toggle('is-picked', i === index));
    showTip(svg.parentNode, { x: (index * pitch + size / 2) * ratio, y: 4, strong: weeks[index].detail, text: weeks[index].label, flip: false });
  };

  const svg = s('svg', {
    class: 'plot', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': describe,
    onpointerdown: pick,
    onpointermove: (event) => { if (event.pointerType !== 'mouse' || event.buttons) pick(event); },
  },
  s('rect', { class: 'hit', x: 0, y: 0, width, height }),
  weeks.map((week, i) => s('rect', { class: `wk wk-${weekLevel(week.count, target)}`, x: round1(i * pitch), y: 0, width: size, height: size, rx: 6 })),
    s('text', { class: 'axis-text', x: 0, y: height - 6, 'text-anchor': 'start' }, weeks[0].short),
    s('text', { class: 'axis-text', x: round1((weeks.length - 1) * pitch + size), y: height - 6, 'text-anchor': 'end' }, 'This week'));

  return h('div', { class: 'chart chart-strip' }, svg, h('div', { class: 'tip', role: 'status' }));
}

/**
 * Upright bars in one colour from a base of zero, one for each even step of
 * time. A step still in progress is drawn paler, so a short bar there does
 * not read as a bad week.
 * bars: [{ value, label, detail, part }], oldest first; `first` and `last` name the ends of the axis.
 */
export function columnChart({ bars, width, describe, first, last }) {
  const height = 176;
  const m = { top: 14, right: 6, bottom: 26, left: 34 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const scale = niceScale(0, Math.max(1, ...bars.map((b) => b.value)), 3);
  const pitch = iw / bars.length;
  const bw = round1(Math.max(4, Math.min(24, pitch - 6)));
  const xOf = (i) => m.left + i * pitch + (pitch - bw) / 2;
  const yOf = (v) => m.top + ih - (v / scale.hi) * ih;
  const base = m.top + ih;

  // A bar with a flat foot on the base line and a rounded top.
  const column = (x, value) => {
    const top = round1(yOf(value));
    const r = Math.min(4, bw / 2, (base - top) / 2);
    return `M${round1(x)} ${base}V${round1(top + r)}a${r} ${r} 0 0 1 ${r} ${-r}h${round1(bw - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}V${base}z`;
  };

  // The bars are narrower than a finger, so the whole plot is one target: a tap picks the bar under it, a slide moves along.
  const pick = (event) => {
    const svg = event.currentTarget;
    const box = svg.getBoundingClientRect();
    const ratio = box.width / width;
    const px = (event.clientX - box.left) / ratio;
    const index = Math.max(0, Math.min(bars.length - 1, Math.floor((px - m.left) / pitch)));
    svg.querySelectorAll('.col-bar, .col-stub').forEach((el) => el.classList.toggle('is-picked', Number(el.dataset.index) === index));
    showTip(svg.parentNode, { x: (xOf(index) + bw / 2) * ratio, y: yOf(bars[index].value) * ratio, strong: bars[index].detail, text: bars[index].label });
  };

  const svg = s('svg', {
    class: 'plot', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': describe,
    onpointerdown: pick,
    onpointermove: (event) => { if (event.pointerType !== 'mouse' || event.buttons) pick(event); },
  },
  s('rect', { class: 'hit', x: 0, y: 0, width, height }),
  scale.ticks.map((tick) => [
    s('line', { class: 'grid-line', x1: m.left, x2: m.left + iw, y1: round1(yOf(tick)), y2: round1(yOf(tick)) }),
    s('text', { class: 'axis-text', x: m.left - 8, y: round1(yOf(tick)) + 4, 'text-anchor': 'end' }, String(tick)),
  ]),
  bars.map((bar, i) => (bar.value > 0
    ? s('path', { class: `col-bar${bar.part ? ' is-part' : ''}`, d: column(xOf(i), bar.value), dataset: { index: i } })
    // Nothing that week: a mark on the base line, so the week is still there to tap.
    : s('rect', { class: 'col-stub', x: round1(xOf(i)), y: base - 2, width: bw, height: 2, rx: 1, dataset: { index: i } }))),
  s('text', { class: 'axis-text', x: m.left, y: height - 8, 'text-anchor': 'start' }, first),
  s('text', { class: 'axis-text', x: m.left + iw, y: height - 8, 'text-anchor': 'end' }, last));

  return h('div', { class: 'chart chart-columns' }, svg, h('div', { class: 'tip', role: 'status' }));
}

/**
 * One bar divided into the parts of a whole, with a gap between parts. Each
 * part has its own colour class (mix-<key>), and the legend beside the chart
 * names each with a mark as well as a colour.
 * parts: [{ key, label, value, detail }]
 */
export function mixBar({ parts, width, describe }) {
  const height = 44; // a touch target
  const barH = 16;
  const y = (height - barH) / 2;
  const gap = 2;
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((n, p) => n + p.value, 0) || 1;
  const room = width - gap * Math.max(0, shown.length - 1);
  // No part is drawn thinner than it can be seen or tapped at.
  const least = 6;
  const spare = room - least * shown.length;
  let x = 0;
  const boxes = shown.map((part) => {
    const w = round1(least + (part.value / total) * spare);
    const box = { part, x: round1(x), w };
    x += w + gap;
    return box;
  });

  // A part may be thinner than a finger, so the whole bar is one target. A touch on a thin part
  // picks it. A touch beside one, within the width a finger needs, picks it too, the nearest
  // first: otherwise the wide part next to it would take every touch meant for it.
  const FINGER = 44;
  const pick = (event) => {
    const svg = event.currentTarget;
    const frame = svg.getBoundingClientRect();
    const ratio = frame.width / width;
    const px = (event.clientX - frame.left) / ratio;
    let hit = boxes.find((box) => px >= box.x && px <= box.x + box.w) || null;
    if (!hit || hit.w >= FINGER) {
      let nearest = Infinity;
      for (const box of boxes) {
        if (box.w >= FINGER) continue;
        const gap = px < box.x ? box.x - px : px - (box.x + box.w);
        if (gap <= (FINGER - box.w) / 2 && gap < nearest) { hit = box; nearest = gap; }
      }
    }
    if (hit) showTip(svg.parentNode, { x: (hit.x + hit.w / 2) * ratio, y: y * ratio, strong: hit.part.detail, text: hit.part.label, flip: false });
  };

  const svg = s('svg', {
    class: 'plot', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': describe,
    onpointerdown: pick,
    onpointermove: (event) => { if (event.pointerType !== 'mouse' || event.buttons) pick(event); },
  },
  s('rect', { class: 'hit', x: 0, y: 0, width, height }),
  boxes.map((box) => s('rect', { class: `mix-seg mix-${box.part.key}`, x: box.x, y, width: box.w, height: barH, rx: 4 })));

  return h('div', { class: 'chart chart-mix' }, svg, h('div', { class: 'tip', role: 'status' }));
}

/**
 * The shape of a lift's recent sessions, small enough for a row of a list.
 * It has no axes and takes no taps: the row's own words carry the figures,
 * and the row opens the full chart.
 */
export function sparkline({ values, width = 64, height = 28 }) {
  if (!values || !values.length) return null;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const xOf = (i) => (values.length === 1 ? width - pad : pad + (i / (values.length - 1)) * (width - 2 * pad));
  const yOf = (v) => (max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - 2 * pad));
  const xy = values.map((v, i) => [round1(xOf(i)), round1(yOf(v))]);
  const end = xy[xy.length - 1];
  return s('svg', { class: 'spark', viewBox: `0 0 ${width} ${height}`, width, height, 'aria-hidden': 'true' },
    xy.length > 1 ? s('path', { class: 'spark-line', d: `M${xy.map((p) => p.join(' ')).join('L')}` }) : null,
    s('circle', { class: 'spark-dot', cx: end[0], cy: end[1], r: 3 }));
}

/** The table view every chart has. */
export function dataTable({ caption, head, rows }) {
  return h('div', { class: 'table-wrap' },
    h('table', { class: 'data' },
      h('caption', { class: 'sr-only' }, caption),
      h('thead', null, h('tr', null, head.map((cell) => h('th', { scope: 'col' }, cell)))),
      h('tbody', null, rows.map((cells) => h('tr', null,
        cells.map((cell, i) => (i === 0 ? h('th', { scope: 'row' }, cell) : h('td', null, cell))))))));
}

/** A card holding a chart, with the switch to its table. */
export function chartCard({ key, title, subtitle, controls, tableOn, onToggleTable, chart, table, legend, footnote, empty }) {
  return h('section', { class: 'card chart-card', key },
    h('div', { class: 'chart-head' },
      h('div', { class: 'chart-titles' },
        h('h2', { class: 'card-title' }, title),
        subtitle ? h('p', { class: 'card-sub' }, subtitle) : null),
      empty ? null : h('button', {
        class: `icon-btn is-plain${tableOn ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(Boolean(tableOn)),
        'aria-label': tableOn ? `Show ${title} as a chart` : `Show ${title} as a table`,
        dataset: { action: 'table' },
        onclick: onToggleTable,
      }, icon(tableOn ? 'chart' : 'table', 22))),
    controls || null,
    empty ? h('p', { class: 'empty-note' }, empty) : tableOn ? table() : [chart(), legend || null],
    footnote ? h('p', { class: 'fineprint' }, footnote) : null);
}
