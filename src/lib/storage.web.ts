// Web: Bible books are saved in the browser's IndexedDB so the website also reads offline.
let dbPromise: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open('mercy-lamp', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('books');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function readCached(key: string): Promise<string | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const q = d.transaction('books').objectStore('books').get(key);
      q.onsuccess = () => resolve((q.result as string | undefined) ?? null);
      q.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeCached(key: string, value: string): Promise<boolean> {
  const d = await db();
  if (!d) return false;
  return new Promise((resolve) => {
    try {
      const t = d.transaction('books', 'readwrite');
      t.objectStore('books').put(value, key);
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
