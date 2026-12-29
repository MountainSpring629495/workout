/**
 * Appearance: the colour theme, and the icon the app has on the Home Screen.
 *
 * The theme changes at once. The icon cannot: iOS gives a web app its icon at
 * the moment it is added to the Home Screen and never looks again. So choosing
 * an icon sets the one this page offers when it is added, and the screen says
 * plainly how to get it onto the Home Screen, with the log carried across as a
 * backup.
 */

import { h, icon, openSheet, toast } from '../ui.js';
import { TINTS, ICON_DESIGNS, ICON_COLOURS, DEFAULT_ICON, iconId, parseIcon, iconName, tintName } from '../themes.js';
import { navBar, section, group, row, note, appMark } from './parts.js';

/** The word as the phone itself spells it. */
const colourWord = () => (/^en-us$/i.test(globalThis.navigator?.language || '') ? 'Color' : 'Colour');

/** The two rows in Settings. */
export function appearanceRows(app) {
  const look = app.doc.settings.appearance;
  return group(
    row({ title: 'Theme', lead: icon('swatch', 24), value: tintName(look.tint), action: 'theme', onClick: () => app.go({ name: 'theme' }) }),
    row({ title: 'App Icon', lead: icon('appicon', 24), value: iconName(look.icon), action: 'app-icon', onClick: () => app.go({ name: 'appicon' }) }));
}

/** One colour to choose: a disc of it with its name underneath, ticked when it is the one in use. */
function swatch({ id, name, on, kind, onClick }) {
  return h('button', {
    class: `tint c-${id}${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': name,
    dataset: { [kind]: id }, onclick: onClick,
  },
  h('span', { class: 'tint-dot' }, on ? icon('check', 20) : null),
  h('span', { class: 'tint-name' }, name));
}

export function themeScreen(app) {
  const current = app.doc.settings.appearance.tint;
  return {
    key: 'theme',
    bar: navBar({ title: 'Theme', onBack: () => app.back(), backLabel: 'Settings' }),
    body: [
      section(null,
        h('div', { class: 'card' },
          h('div', { class: 'tints', role: 'group', 'aria-label': `Theme ${colourWord().toLowerCase()}` }, TINTS.map((tint) => swatch({
            ...tint, kind: 'tint', on: tint.id === current,
            onClick: () => app.update((doc) => { doc.settings.appearance.tint = tint.id; }),
          })))),
        note('The theme colours the buttons, what is selected and what is done, the charts, and the light behind every screen.'),
        note('Light and dark are not set here. They follow your iPhone, at sunset and sunrise too.')),
    ],
  };
}

/* ---------------------------- the icon ---------------------------- */

/** The address that opens this app in a browser with an icon already chosen. */
function addressWith(iconChosen) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?icon=${iconChosen}`;
}

async function copyLink(app) {
  const address = addressWith(app.doc.settings.appearance.icon);
  try {
    await navigator.clipboard.writeText(address);
    toast('Link copied');
  } catch {
    // The phone would not copy it for us: show it, so it can be copied by hand.
    openSheet((close) => [
      h('h2', { class: 'sheet-title' }, 'Copy This Link'),
      h('p', { class: 'sheet-text' }, 'Touch and hold the address to copy it, then paste it into Safari.'),
      h('p', { class: 'linkbox' }, address),
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', dataset: { action: 'cancel' }, onclick: () => close() }, 'Done')),
    ], { label: 'Copy This Link' });
  }
}

function step(number, text, action) {
  return h('li', { class: 'howto-step' },
    h('span', { class: 'howto-num', 'aria-hidden': 'true' }, String(number)),
    h('div', { class: 'howto-text' }, h('p', null, text), action || null));
}

/** How the chosen icon gets onto the Home Screen: from a browser it is one step, from the app itself it is a move. */
function howTo(app) {
  if (!app.standalone) {
    return [
      h('ol', { class: 'card howto', key: 'howto' },
        step(1, 'Tap Share in Safari\u2019s toolbar.'),
        step(2, 'Tap Add to Home Screen, and leave Open as Web App on.'),
        step(3, 'Tap Add. The app gets the icon shown above.')),
      note('Moving from an icon you already have? Open the new one and choose Restore from a Backup to bring your log across.'),
    ];
  }
  return [
    h('ol', { class: 'card howto', key: 'howto' },
      step(1, 'Export a backup, so your log can come with you.',
        h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'icon-export' }, onclick: () => app.exportBackup() }, icon('export', 18), 'Export Backup')),
      step(2, 'Copy this app\u2019s link and open it in Safari.',
        h('button', { class: 'btn btn-fill btn-small', type: 'button', dataset: { action: 'icon-link' }, onclick: () => copyLink(app) }, icon('copy', 18), 'Copy Link')),
      step(3, 'In Safari, tap Share, then Add to Home Screen, and leave Open as Web App on.'),
      step(4, 'Open the new icon and choose Restore from a Backup.'),
      step(5, 'Remove the old icon: touch and hold it, then tap Remove App.')),
    note('iOS gives an app its icon at the moment it is added to the Home Screen, so the one you have now stays as it is. The new icon is a second copy of the app, which starts empty. That is why your log goes across as a backup.'),
  ];
}

function pickers(app) {
  const look = app.doc.settings.appearance;
  const current = parseIcon(look.icon) || parseIcon(DEFAULT_ICON);
  const choose = (design, colour) => app.update((doc) => { doc.settings.appearance.icon = iconId(design, colour); });
  return [
    section('Design',
      h('div', { class: 'card' },
        h('div', { class: 'designs', role: 'group', 'aria-label': 'Icon design' }, ICON_DESIGNS.map((design) => {
          const on = design.id === current.design.id;
          return h('button', {
            class: `design${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': design.name,
            dataset: { design: design.id }, onclick: () => choose(design.id, current.colour.id),
          },
          appMark(iconId(design.id, current.colour.id), 56),
          h('span', { class: 'design-name' }, design.name));
        })))),
    section(colourWord(),
      h('div', { class: 'card' },
        h('div', { class: 'tints is-six', role: 'group', 'aria-label': `Icon ${colourWord().toLowerCase()}` }, ICON_COLOURS.map((colour) => swatch({
          ...colour, kind: 'colour', on: colour.id === current.colour.id,
          onClick: () => choose(current.design.id, colour.id),
        }))))),
  ];
}

/** The icon as it will sit on a Home Screen: at its real size, with the app's name under it. */
function stage(app) {
  const chosen = app.doc.settings.appearance.icon;
  return h('div', { class: 'icon-stage', key: 'stage' },
    h('div', { class: 'home-icon', dataset: { icon: chosen } },
      appMark(chosen, 60),
      h('span', { class: 'home-icon-name' }, 'Workout')));
}

/** Settings, App Icon. */
export function appIconScreen(app) {
  return {
    key: 'appicon',
    bar: navBar({ title: 'App Icon', onBack: () => app.back(), backLabel: 'Settings' }),
    body: [
      stage(app),
      pickers(app),
      section(app.standalone ? 'Getting It onto Your Home Screen' : 'Add It to Your Home Screen', howTo(app)),
    ],
  };
}

/**
 * The same choice, standing alone: what the app shows in a browser when it
 * was opened to be added to the Home Screen.
 */
export function installScreen(app) {
  return {
    key: 'install',
    bar: navBar({
      action: h('button', { class: 'nav-action', type: 'button', dataset: { action: 'install-done' }, onclick: () => app.view((ui) => { ui.install = false; }) }, 'Not Now'),
    }),
    body: [
      stage(app),
      h('header', { class: 'install-head' },
        h('h1', { class: 'install-title' }, 'Add to Home Screen'),
        h('p', { class: 'lead' }, 'From its own icon the app keeps its log, works with no signal, and opens like any other app.')),
      howTo(app),
      pickers(app),
    ],
  };
}
