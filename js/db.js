export const DB_NAME = 'life-rpg-2';
export const DB_VERSION = 2;
export const STORES = [
  'meta', 'quests', 'transactions', 'entries', 'goals', 'activity',
  'achievements', 'calendarEvents', 'activityLedger', 'questHistory', 'settings'
];

let dbPromise;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // Existing stores are deliberately retained: upgrading v1 to v2 is additive.
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    request.onerror = () => { dbPromise = null; reject(request.error); };
    request.onblocked = () => reject(new Error('Database upgrade is blocked by another open LIFE RPG tab.'));
  });
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function all(store) {
  const db = await openDB();
  if (!STORES.includes(store)) throw new TypeError(`Unknown store: ${store}`);
  return (await requestResult(db.transaction(store, 'readonly').objectStore(store).getAll())) || [];
}

export async function get(store, id) {
  const db = await openDB();
  if (!STORES.includes(store)) throw new TypeError(`Unknown store: ${store}`);
  return requestResult(db.transaction(store, 'readonly').objectStore(store).get(id));
}

export async function put(store, value) {
  const db = await openDB();
  if (!STORES.includes(store)) throw new TypeError(`Unknown store: ${store}`);
  if (!value || value.id === undefined || value.id === null) {
    throw new TypeError('Stored records must have an id');
  }
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Database transaction aborted'));
  });
  return value;
}

export async function remove(store, id) {
  const db = await openDB();
  if (!STORES.includes(store)) throw new TypeError(`Unknown store: ${store}`);
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Database transaction aborted'));
  });
}

export async function clearStores(names) {\n  const unique = [...new Set(names)];\n  if (!unique.length || unique.some(name => !STORES.includes(name))) throw new TypeError('Unknown or empty store list');\n  const db = await openDB();\n  const tx = db.transaction(unique, 'readwrite');\n  for (const name of unique) tx.objectStore(name).clear();\n  await new Promise((resolve, reject) => {\n    tx.oncomplete = resolve;\n    tx.onerror = () => reject(tx.error);\n    tx.onabort = () => reject(tx.error || new Error('Clear transaction aborted'));\n  });\n}\n\nexport async function clearAndRestore(data) {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const store of STORES) {
    const objectStore = tx.objectStore(store);
    objectStore.clear();
    for (const item of data?.[store] || []) objectStore.put(item);
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Restore transaction aborted'));
  });
}

export async function readSnapshot() {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readonly');
  const snapshot = {};
  await Promise.all(STORES.map(store => requestResult(tx.objectStore(store).getAll())
    .then(records => { snapshot[store] = records || []; })));
  return snapshot;
}
