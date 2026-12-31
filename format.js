/**
 * Words and number formats. No DOM. Reads the device time zone only to turn a
 * timestamp into a local calendar day.
 */

const pad = (n) => String(n).padStart(2, '0');
const TIMES = '\u00d7';

export function fmtWeight(w) {
  return String(Math.round(Number(w) * 100) / 100);
}

export const lb = (w) => `${fmtWeight(w)} lb`;

export function fmtNumber(n) {
  return Math.round(n).toLocaleString('en-US');
}

/** 0.118 -> "12%" */
export function fmtPct(ratio) {
  return `${Math.round(Math.abs(ratio) * 100)}%`;
}

/** A change with its sign: 10 -> "+10", -2.5 -> "−2.5", 0 -> "0". The minus is a real minus sign. */
export function fmtSigned(n) {
  const value = Math.round(Number(n) * 10) / 10;
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '\u2212'}${Math.abs(value)}`;
}

/** 1 -> "1 session", 3 -> "3 sessions" */
export function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** 150 -> "2:30", 3725 -> "1:02:05" */
export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}:${pad(s % 60)}`;
  return `${Math.floor(m / 60)}:${pad(m % 60)}:${pad(s % 60)}`;
}

/** 65 -> "1 h 5 min" */
export function fmtMinutes(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
}

/** Local calendar day of a timestamp, as "YYYY-MM-DD". */
export function localDateKey(value) {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A date key as a local Date at noon, safe to format. */
export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function fmtDate(value, options = { weekday: 'short', day: 'numeric', month: 'short' }) {
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleDateString(undefined, options);
}

/** "today", "yesterday", "3 days ago", or a date. */
export function fmtAgo(iso, nowMs) {
  const days = Math.round((dateFromKey(localDateKey(nowMs)) - dateFromKey(localDateKey(iso))) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return fmtDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "95 lb x 12, 12, 12", or each set in full when the weights differ. */
export function setsText(sets, bodyweight = false) {
  if (!sets || !sets.length) return 'No sets';
  if (bodyweight) return `${sets.map((s) => s.reps).join(', ')} reps`;
  const same = sets.every((s) => s.weight === sets[0].weight);
  if (same) return `${lb(sets[0].weight)} ${TIMES} ${sets.map((s) => s.reps).join(', ')}`;
  return sets.map((s) => `${fmtWeight(s.weight)} ${TIMES} ${s.reps}`).join(' \u00b7 ');
}

/** How to load a weight, in words. `one`: the lift uses a single dumbbell. */
export function breakdownText(b, one = false) {
  if (!b) return '';
  const list = (plates) => plates.map(fmtWeight).join(' + ');
  switch (b.kind) {
    case 'bar': return b.perSide.length ? `${list(b.perSide)} per side` : 'Bar only';
    case 'landmine': return b.plates.length ? `${list(b.plates)} on the end` : 'No plates, bar only';
    case 'cable': return b.horn.length ? `Pin at ${fmtWeight(b.pin)}, plus ${list(b.horn)} on the horn` : `Pin at ${fmtWeight(b.pin)}`;
    case 'dumbbell': return one ? 'One dumbbell' : `${fmtWeight(b.each)} in each hand`;
    default: return '';
  }
}

export const OUTCOME_LABEL = { progress: 'Progress', hold: 'Hold', miss: 'Miss', skipped: 'Skipped', top: 'Top of range' };

/** A finished exercise's result in plain words. `entry` is a stored session entry. */
export function outcomeText(entry, exercise) {
  const bodyweight = exercise?.load === 'bodyweight';
  const { lo, hi } = entry.prescribed;
  switch (entry.outcome) {
    case 'progress':
      return `Next time: ${lb(entry.nextTarget)}`;
    case 'top':
      return exercise?.harder
        ? `Top of the range reached. Try a harder variation: ${exercise.harder}.`
        : 'Top of the range reached. Try a harder variation.';
    case 'hold':
      if (bodyweight) return `Aim for ${hi} reps on every set`;
      if (entry.atMax) return `Stay at ${lb(entry.nextTarget)}. This is the heaviest weight you can load, so add reps.`;
      if (entry.stepTooLarge) return `Stay at ${lb(entry.nextTarget)}. The next weight up is too big a jump. Smaller plates would let you move on.`;
      return `Stay at ${lb(entry.nextTarget)} and aim for ${entry.repGoal} reps`;
    case 'miss':
      if (entry.deload) return `Two misses in a row. Next time: ${lb(entry.nextTarget)}, then build back up.`;
      return `Stay at ${lb(entry.nextTarget)} and aim for at least ${lo} reps on every set`;
    default:
      return entry.nextTarget != null ? `Not done. The target stays at ${lb(entry.nextTarget)}.` : 'Not done';
  }
}

/** A record in plain words. */
export function recordText(rec, lo) {
  switch (rec.type) {
    case 'e1rm': return `Best estimated 1RM: ${lb(Math.round(rec.value))} (${fmtWeight(rec.weight)} ${TIMES} ${rec.reps})`;
    case 'weight': return `Heaviest for ${lo}+ reps: ${lb(rec.weight)} ${TIMES} ${rec.reps}`;
    case 'reps': return rec.weight == null ? `Most reps in a set: ${rec.reps}` : `Most reps at ${lb(rec.weight)}: ${rec.reps}`;
    default: return '';
  }
}

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday-first order of weekday numbers. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
