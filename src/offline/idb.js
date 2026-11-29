// Minimal IndexedDB key-value store for the offline snapshot (no dependency).
const DB_NAME = "bil-offline";
const STORE = "kv";

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

// If the browser's storage never answers (it can hang, e.g. while another
// frozen tab holds the database), give up instead of blocking the app forever.
const IDB_TIMEOUT_MS = 4000;

function withTimeout(promise) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("IndexedDB did not respond")), IDB_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

function run(mode, action) {
  return withTimeout(runNow(mode, action)).catch((error) => {
    // Forget a hung connection so the next call opens a fresh one.
    if (error?.message === "IndexedDB did not respond") dbPromise = null;
    throw error;
  });
}

function runNow(mode, action) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const idbGet = (key) => run("readonly", (store) => store.get(key));
export const idbSet = (key, value) => run("readwrite", (store) => store.put(value, key));
export const idbDelete = (key) => run("readwrite", (store) => store.delete(key));
