/** Settings, the equipment editors behind it, and backup export and import. */

import { h, icon, toggle, numberField, openSheet, confirmSheet, noticeSheet, typedConfirmSheet, toast } from '../ui.js';
import * as S from '../session.js';
import { migrate, backupFileName, dumbbellPreset } from '../model.js';
import { fmtAgo, fmtDate, fmtWeight, localDateKey } from '../format.js';
import { titleBar, navBar, section, group, row, note, chevron } from './parts.js';
import { barsEditor, platesEditor, cableEditor, dumbbellEditor, daysEditor, easeInEditor } from './equipment.js';
import { appearanceRows } from './appearance.js';
import { profileRow } from './profile.js';
import { openLibrary } from './library.js';

const round2 = (n) => Math.round(n * 100) / 100;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------------------------- backup ---------------------------- */

/**
 * Export the whole document as a JSON file: through the share sheet where the
 * phone offers it, otherwise as a download link.
 */
export async function exportBackup(app) {
  const stamp = new Date(app.now()).toISOString();
  const copy = JSON.parse(JSON.stringify(app.doc));
  copy.lastBackupAt = stamp;
  const text = JSON.stringify(copy, null, 2);
  const name = backupFileName(localDateKey(app.now()));
  const done = () => {
    app.update((doc) => { doc.lastBackupAt = stamp; });
    toast('Backup exported');
  };

  let file = null;
  try { file = new File([text], name, { type: 'application/json' }); } catch { file = null; }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Workout backup' });
      done();
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const sheet = openSheet((close) => [
    h('h2', { class: 'sheet-title' }, 'Save Your Backup'),
    h('p', { class: 'sheet-text' }, `Save ${name} somewhere outside this app, such as Files or iCloud Drive.`),
    h('div', { class: 'sheet-actions' },
      h('a', {
        class: 'btn btn-primary', href: url, download: name, dataset: { action: 'download' },
        onclick: () => { done(); setTimeout(() => close(), 400); },
      }, 'Save Backup File'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel')),
  ], { label: 'Save Your Backup' });
  sheet.closed.then(() => setTimeout(() => URL.revokeObjectURL(url), 60000));
}

/** Read a backup file, check it, and replace the stored document once the owner confirms. */
export async function importBackupFile(app, file) {
  let doc;
  try {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { throw new Error('This file is not a workout backup.'); }
    doc = migrate(parsed);
  } catch (error) {
    await noticeSheet({ title: 'Import Failed', message: error.message });
    return false;
  }
  const when = doc.lastBackupAt ? ` from ${fmtDate(doc.lastBackupAt, { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  const holds = `This backup${when} holds ${plural(doc.sessions.length, 'workout')}`;
  // On a phone that has not been set up there is nothing to lose, so the question is a plain one.
  const nothingHere = !app.doc.setupComplete && app.doc.sessions.length === 0;
  const ok = await confirmSheet(nothingHere
    ? {
      title: 'Restore this backup?',
      message: `${holds}, with your equipment, settings and targets.`,
      confirm: 'Restore Backup',
    }
    : {
      title: 'Replace everything on this phone?',
      message: `${holds}. It will replace the ${plural(app.doc.sessions.length, 'workout')} on this phone, along with your settings and targets. This cannot be undone.`,
      confirm: 'Replace with Backup', destructive: true,
    });
  if (!ok) return false;
  app.replaceDoc(doc);
  toast('Backup restored');
  return true;
}

/** The hidden file picker behind every "import a backup" control. */
export function backupFileInput(app) {
  return h('input', {
    class: 'sr-only', type: 'file', accept: '.json,application/json', 'aria-label': 'Choose a backup file',
    onchange: (event) => {
      const input = event.currentTarget;
      const file = input.files && input.files[0];
      input.value = '';
      if (file) importBackupFile(app, file);
    },
  });
}

/* ---------------------------- screens ---------------------------- */

function fmtBytes(bytes) {
  if (bytes == null) return null;
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

function equipmentRows(app) {
  const s = app.doc.settings;
  const sizes = Object.values(s.platePairs).filter((pairs) => pairs > 0).length;
  const preset = dumbbellPreset(s.dumbbells);
  const dumbbells = preset ? preset.name.replace(/^Bowflex /, '') : s.dumbbells.length ? plural(s.dumbbells.length, 'weight') : 'None listed';
  return group(
    row({ title: 'Bars and Plates', value: `${fmtWeight(s.barWeight)} lb bar, ${plural(sizes, 'plate size')}`, action: 'equip-bars', onClick: () => app.go({ name: 'equipment', section: 'bars' }) }),
    row({ title: 'Cable Stack', value: `${fmtWeight(s.cable.step)} lb steps to ${fmtWeight(s.cable.max)} lb`, action: 'equip-cable', onClick: () => app.go({ name: 'equipment', section: 'cable' }) }),
    row({ title: 'Dumbbells', value: dumbbells, action: 'equip-dumbbells', onClick: () => app.go({ name: 'equipment', section: 'dumbbells' }) }));
}

function incrementRows(app) {
  const inc = app.doc.settings.increments;
  const set = (field) => (n) => app.update((doc) => { doc.settings.increments[field] = round2(Math.max(0.5, Math.min(50, n))); });
  return [
    group(
      row({
        title: 'Standard Increase', sub: 'Barbell, Smith and landmine lifts',
        trailing: numberField({ value: inc.standard, unit: 'lb', label: 'Standard increase in pounds', onChange: set('standard'), onBlur: () => app.render() }),
      }),
      row({
        title: 'Heavy Lower-Body Increase', sub: `Barbell and Smith lifts at ${fmtWeight(inc.heavyLowerFrom)} lb or more`,
        trailing: numberField({ value: inc.heavyLower, unit: 'lb', label: 'Heavy lower-body increase in pounds', onChange: set('heavyLower'), onBlur: () => app.render() }),
      })),
    note('These are minimums. The next target is the lightest weight you can load at or above the increase. Cable and dumbbell lifts move to the next weight you can load.'),
  ];
}

function backupRows(app) {
  const doc = app.doc;
  const since = S.sessionsSinceBackup(doc);
  return [
    group(
      row({ title: 'Export Backup', lead: icon('export', 24), action: 'export', onClick: () => app.exportBackup() }),
      h('label', { class: 'row is-button', dataset: { action: 'import' } },
        h('span', { class: 'row-lead' }, icon('import', 24)),
        h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, 'Import Backup')),
        chevron(),
        backupFileInput(app)),
      row({
        title: 'Last Backup',
        sub: since > 0 ? `${plural(since, 'workout')} since then` : null,
        value: doc.lastBackupAt ? fmtAgo(doc.lastBackupAt, app.now()) : 'Never',
      })),
    note('Your log lives only on this phone. Removing the Home Screen icon removes the data, so export a backup first and keep the file somewhere safe.'),
  ];
}

function storageRows(app) {
  const { storage, sw, doc } = app;
  const kept = storage.persisted === true ? 'Protected' : storage.persisted === false ? 'Not guaranteed' : 'Unknown';
  const offline = sw.ready ? 'Ready' : sw.supported ? 'Not yet' : 'Not available';
  const size = fmtBytes(storage.usage);
  return [
    group(
      storage.ok ? null : row({ title: 'Changes Are Not Being Saved', sub: storage.error || 'Storage is not available', tone: 'danger' }),
      row({ title: 'Storage', sub: 'Whether iOS has agreed to keep this app\u2019s data', value: kept }),
      row({ title: 'Offline Use', sub: 'The app files are saved on this phone', value: offline }),
      row({ title: 'Log', value: plural(doc.sessions.length, 'workout') }),
      size ? row({ title: 'Space Used', sub: 'App files and log together', value: size }) : null,
      // The app is drawn for 402 by 874. This is where to check what the phone really gives it.
      row({ title: 'Screen', sub: app.standalone ? 'Opened from the Home Screen' : 'Opened in a browser', value: `${window.innerWidth} \u00d7 ${window.innerHeight}` })),
    storage.persisted === false
      ? note('Open the app from its Home Screen icon. Used that way, iOS keeps its data and does not apply the 7-day limit that Safari applies to websites.')
      : null,
  ];
}

function aboutRows(app) {
  const busy = Boolean(app.doc.activeSession);
  return group(
    row({ title: 'Version', value: app.version }),
    app.sw.waiting
      ? row({
        title: 'Update Ready', sub: busy ? 'Finish your workout first' : 'Restarts the app with the new version',
        trailing: h('button', { class: 'btn btn-fill btn-small', type: 'button', disabled: busy, dataset: { action: 'update' }, onclick: () => app.applyUpdate() }, 'Update'),
      })
      : row({ title: 'Check for Update', action: 'check-update', onClick: () => app.checkForUpdate() }));
}

async function erase(app) {
  const ok = await typedConfirmSheet({
    title: 'Erase all data?',
    message: 'This removes every workout, target and setting from this phone and starts setup again. Export a backup first if you might want them back.',
    word: 'ERASE',
    confirm: 'Erase Everything',
  });
  if (ok) app.eraseAll();
}

export function settingsScreen(app) {
  const s = app.doc.settings;
  return {
    bar: navBar({ title: 'Settings', large: true }),
    body: [
      titleBar({ title: 'Settings' }),
      section('Appearance', appearanceRows(app)),
      section('Program', group(
        profileRow(app),
        row({ title: 'Exercise Library', lead: icon('library', 24), action: 'library', onClick: () => openLibrary(app) }))),
      section('Equipment', equipmentRows(app)),
      section('Training Days', daysEditor(app)),
      section('Progression', easeInEditor(app), incrementRows(app)),
      section('Rest Timer',
        group(row({
          title: 'Sound When Rest Ends',
          trailing: toggle({
            checked: s.timerSound, label: 'Sound When Rest Ends',
            onChange: (on) => {
              app.update((doc) => { doc.settings.timerSound = on; });
              if (on) app.previewSound();
            },
          }),
        })),
        note('The timer runs while the app is open. The sound is muted when the phone is in silent mode.')),
      section('Backup', backupRows(app)),
      section('On This Phone', storageRows(app)),
      section('About', aboutRows(app)),
      section(null, group(row({ title: 'Erase All Data', tone: 'danger', action: 'erase', onClick: () => erase(app) }))),
    ],
  };
}

const SECTIONS = {
  bars: { title: 'Bars and Plates', body: (app) => [section('Bars', barsEditor(app)), section('Plates, in Pairs', platesEditor(app))] },
  cable: { title: 'Cable Stack', body: (app) => section(null, cableEditor(app)) },
  dumbbells: { title: 'Dumbbells', body: (app) => section(null, dumbbellEditor(app)) },
};

export function equipmentScreen(app, route) {
  const def = SECTIONS[route.section] || SECTIONS.bars;
  return {
    key: `equipment-${route.section}`,
    bar: navBar({ title: def.title, onBack: () => app.back(), backLabel: 'Settings' }),
    body: [def.body(app)],
  };
}
