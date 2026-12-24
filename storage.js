/**
 * Storage: one JSON document in IndexedDB.
 *
 * Every save is a single transaction that first copies the current good
 * document to "previous" and then writes the new one. IndexedDB applies a
 * transaction completely or not at all, so a failed or interrupted write leaves
 * both copies as they were, and a document that cannot be read falls back to
 * the previous good copy.
 */

import { migrate, isUsable } from './model.js';

const DB_NAME = 'workout-tracker';
const STORE = 'state';
const CURRENT = 'current';
const PREVIOUS = 'previous';

let opening = null;

function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) { reject(new Error('This browser has no storage for the app.')); return; }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Storage could not be opened.'));
      request.onblocked = () => reject(new Error('Storage is in use by another copy of the app.'));
    }).catch((error) => { opening = null; throw error; });
  }
  return opening;
}

function run(mode, work) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Storage write failed.'));
  }));
}

/**
 * Load the document.
 *   doc: the document, or null when nothing usable is stored
 *   recovered: true when the previous good copy was used
 *   damaged: true when something is stored but neither copy can be read
 */
export async function load() {
  const requests = await run('readonly', (store) => [store.get(CURRENT), store.get(PREVIOUS)]);
  const [current, previous] = requests.map((r) => r.result);
  for (const [candidate, recovered] of [[current, false], [previous, true]]) {
    if (candidate == null) continue;
    try {
      return { doc: migrate(candidate), recovered, damaged: false };
    } catch { /* try the other copy */ }
  }
  return { doc: null, recovered: false, damaged: current != null || previous != null };
}

/** Write the document, keeping the last good one as the previous copy. */
export function save(doc) {
  return run('readwrite', (store) => {
    const read = store.get(CURRENT);
    read.onsuccess = () => {
      if (isUsable(read.result)) store.put(read.result, PREVIOUS);
      store.put(doc, CURRENT);
    };
  });
}

/** Replace everything, previous copy included. Used when the owner erases all data. */
export function replaceAll(doc) {
  return run('readwrite', (store) => {
    store.delete(PREVIOUS);
    store.put(doc, CURRENT);
  });
}

/** Whether the browser has promised to keep the data, and how much is stored. */
export async function storageStatus({ request = false } = {}) {
  const manager = globalThis.navigator?.storage;
  const status = { supported: Boolean(manager), persisted: null, usage: null };
  if (!manager) return status;
  try {
    if (manager.persisted) status.persisted = await manager.persisted();
    if (!status.persisted && request && manager.persist) status.persisted = await manager.persist();
    if (manager.estimate) status.usage = (await manager.estimate()).usage ?? null;
  } catch { /* leave what we have */ }
  return status;
}
