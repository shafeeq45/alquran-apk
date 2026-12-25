/**
 * Penyimpanan IndexedDB lokal untuk Mode Offline BilalQur'an.
 * Tidak menumpuk teks Al-Qur'an penuh di localStorage.
 */

export type OfflineStoreName =
  | "mushafPages"
  | "mushaf15Pages"
  | "tajweedPages"
  | "tajweedSurahs"
  | "surahs"
  | "tafsirKemenag"
  | "offlineAudio";

export interface OfflineStats {
  mushafPages: number;
  mushaf15Pages: number;
  surahs: number;
  tafsirKemenag: number;
  offlineAudioCount: number;
  estimatedBytes: number | null;
}

const DB_NAME = "bilalquran_offline_v1";
const DB_VERSION = 2;
const STORES: OfflineStoreName[] = [
  "mushafPages",
  "mushaf15Pages",
  "tajweedPages",
  "tajweedSurahs",
  "surahs",
  "tafsirKemenag",
  "offlineAudio",
];

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name);
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbGet<T>(
  storeName: OfflineStoreName,
  key: IDBValidKey
): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSet<T>(
  storeName: OfflineStoreName,
  key: IDBValidKey,
  value: T
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbCount(storeName: OfflineStoreName): Promise<number> {
  const db = await openOfflineDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.count();
      req.onsuccess = () => resolve(req.result ?? 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function idbClearAll(): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORES, "readwrite");
      for (const name of STORES) {
        tx.objectStore(name).clear();
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDelete(
  storeName: OfflineStoreName,
  key: IDBValidKey
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbClearStore(
  storeName: OfflineStoreName
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const req = tx.objectStore(storeName).clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbGetAll<T>(storeName: OfflineStoreName): Promise<T[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getOfflineStats(): Promise<OfflineStats> {
  const [mushafPages, mushaf15Pages, surahs, tafsirKemenag, offlineAudioCount] =
    await Promise.all([
      idbCount("mushafPages"),
      idbCount("mushaf15Pages"),
      idbCount("surahs"),
      idbCount("tafsirKemenag"),
      idbCount("offlineAudio"),
    ]);

  let estimatedBytes: number | null = null;
  if (
    typeof navigator !== "undefined" &&
    navigator.storage &&
    typeof navigator.storage.estimate === "function"
  ) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === "number") estimatedBytes = est.usage;
    } catch {
      // Abaikan jika browser tidak mengizinkan estimate
    }
  }

  return {
    mushafPages,
    mushaf15Pages,
    surahs,
    tafsirKemenag,
    offlineAudioCount,
    estimatedBytes,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getOfflineKeys(
  storeName: OfflineStoreName
): Promise<IDBValidKey[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}
