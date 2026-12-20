// The only file that talks to IndexedDB. Everything is stored on this device, nowhere else.
const NAME = 'veterans-pain-log';

// Numbered migrations. To change the layout, ADD a step at the end. Never edit, reorder or
// remove one: devices out there have already run them.
const MIGRATIONS = [
  // 1: first version
  (db) => {
    db.createObjectStore('kv', { keyPath: 'key' });       // settings, security
    db.createObjectStore('conditions', { keyPath: 'key' });
    db.createObjectStore('entries', { keyPath: 'id' });
    db.createObjectStore('history', { keyPath: 'id' });   // every earlier version of an entry
    db.createObjectStore('reports', { keyPath: 'id' });   // each printed report
  },
];
export const STORES = ['kv', 'conditions', 'entries', 'history', 'reports'];

let db = null;
export function open(onOutdated = () => {}) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, MIGRATIONS.length);
    req.onupgradeneeded = (ev) => {
      for (let v = ev.oldVersion; v < MIGRATIONS.length; v++) MIGRATIONS[v](req.result, req.transaction);
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      db = req.result;
      // A newer version of the app is opening in another tab: let go so it can upgrade.
      db.onversionchange = () => { db.close(); onOutdated(); };
      resolve();
    };
  });
}

export function readAll() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES);
    const out = {};
    STORES.forEach((s) => { tx.objectStore(s).getAll().onsuccess = (ev) => { out[s] = ev.target.result; }; });
    tx.oncomplete = () => resolve(out);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// Save several records together: all of them are saved, or none.
// changes: [[storeName, record], ...]. wipe: empty the log first (lock screen "start fresh" only).
export function write(changes, { wipe = false } = {}) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite', { durability: 'strict' });
    if (wipe) STORES.forEach((s) => tx.objectStore(s).clear());
    changes.forEach(([s, rec]) => tx.objectStore(s).put(rec));
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Could not save'));
  });
}
