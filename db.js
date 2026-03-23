// db.js — thin IndexedDB wrapper

const DB_NAME = 'savestate-db';
const DB_VERSION = 1;

let _dbPromise = null;

function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('domains')) {
        db.createObjectStore('domains', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('tasks')) {
        const ts = db.createObjectStore('tasks', { keyPath: 'id' });
        ts.createIndex('domainId', 'domainId', { unique: false });
      }
    };

    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => { _dbPromise = null; reject(e.target.error); };
  });
  return _dbPromise;
}

function store(db, name, mode = 'readonly') {
  return db.transaction(name, mode).objectStore(name);
}

const DB = {
  async getAll(storeName) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const req = store(db, storeName).getAll();
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  },

  async put(storeName, item) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const req = store(db, storeName, 'readwrite').put(item);
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  },

  async delete(storeName, id) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const req = store(db, storeName, 'readwrite').delete(id);
      req.onsuccess = () => res();
      req.onerror   = () => rej(req.error);
    });
  },
};
