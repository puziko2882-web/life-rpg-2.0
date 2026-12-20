/**
 * Stable data-access boundary for application modules.
 * The legacy db.js API remains available while features migrate incrementally.
 */
export {
  openDB,
  all,
  put,
  remove,
  get,
  clearAndRestore,
  STORES,
  DB_VERSION
} from '../db.js';

export async function exportLocalSnapshot() {
  const { openDB, STORES } = await import('../db.js');
  const db = await openDB();
  const tx = db.transaction(STORES, 'readonly');
  const snapshot = {};
  await Promise.all(STORES.map(store => new Promise((resolve, reject) => {
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => { snapshot[store] = request.result || []; resolve(); };
    request.onerror = () => reject(request.error);
  })));
  return { schemaVersion: 2, exportedAt: new Date().toISOString(), stores: snapshot };
}
