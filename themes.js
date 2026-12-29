/**
 * What the owner can choose under Appearance: a colour theme for the app, and
 * the picture it has on the Home Screen. Names only. The colours are in
 * styles.css, one block per theme, and the pictures are in icons/, drawn by
 * tools/make-icons.mjs. No DOM and no storage.
 *
 * Light and dark are not a choice made here: they follow the phone.
 */

export const TINTS = [
  { id: 'green', name: 'Green' },
  { id: 'teal', name: 'Teal' },
  { id: 'blue', name: 'Blue' },
  { id: 'indigo', name: 'Indigo' },
  { id: 'purple', name: 'Purple' },
  { id: 'pink', name: 'Pink' },
  { id: 'red', name: 'Red' },
  { id: 'orange', name: 'Orange' },
  { id: 'gold', name: 'Gold' },
  { id: 'graphite', name: 'Graphite' },
];

/** The drawings an icon can carry. */
export const ICON_DESIGNS = [
  { id: 'barbell', name: 'Barbell' },
  { id: 'dumbbell', name: 'Dumbbell' },
  { id: 'plate', name: 'Plate' },
  { id: 'bars', name: 'Bars' },
];

/** The tiles a drawing can sit on: every theme colour, and two with no colour. */
export const ICON_COLOURS = [
  ...TINTS,
  { id: 'black', name: 'Black' },
  { id: 'white', name: 'White' },
];

export const DEFAULT_TINT = 'green';
export const DEFAULT_ICON = 'barbell-green';

export const isTint = (id) => TINTS.some((tint) => tint.id === id);

export const iconId = (design, colour) => `${design}-${colour}`;

/** An icon id taken apart, or null when it names no icon. */
export function parseIcon(id) {
  if (typeof id !== 'string') return null;
  const cut = id.indexOf('-');
  if (cut < 1) return null;
  const design = ICON_DESIGNS.find((d) => d.id === id.slice(0, cut));
  const colour = ICON_COLOURS.find((c) => c.id === id.slice(cut + 1));
  return design && colour ? { design, colour } : null;
}

export const isIcon = (id) => parseIcon(id) !== null;

/** Every icon there is, as ids. */
export const ICON_IDS = ICON_DESIGNS.flatMap((design) => ICON_COLOURS.map((colour) => iconId(design.id, colour.id)));

/** The picture for an icon: 180 by 180, filling the square, as the Home Screen wants it. */
export const iconFile = (id) => `icons/app-${isIcon(id) ? id : DEFAULT_ICON}.png`;

export const tintName = (id) => TINTS.find((tint) => tint.id === id)?.name ?? '';

/** "Dumbbell, Blue" */
export function iconName(id) {
  const icon = parseIcon(id);
  return icon ? `${icon.design.name}, ${icon.colour.name}` : '';
}
