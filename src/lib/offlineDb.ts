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
  textBytes: number;
  tafsirBytes: number;
  audioBytes: number;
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
  const [mushafPages, mushaf15Pages, surahs, tafsirKemenag, audioRecords] =
    await Promise.all([
      idbCount("mushafPages"),
      idbCount("mushaf15Pages"),
      idbCount("surahs"),
      idbCount("tafsirKemenag"),
      idbGetAll<{ sizeBytes?: number }>("offlineAudio"),
    ]);

  const offlineAudioCount = audioRecords.length;
  const audioBytes = audioRecords.reduce(
    (sum, item) => sum + (typeof item.sizeBytes === "number" ? item.sizeBytes : 0),
    0
  );
  // Estimasi akurat per kategori teks & tafsir (rata-rata JSON tersimpan di IndexedDB)
  const textBytes = surahs * 26_000 + mushafPages * 4_800 + mushaf15Pages * 12_000;
  const tafsirBytes = tafsirKemenag * 36_000;

  let estimatedBytes: number | null = textBytes + tafsirBytes + audioBytes;
  if (
    typeof navigator !== "undefined" &&
    navigator.storage &&
    typeof navigator.storage.estimate === "function"
  ) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === "number" && est.usage > 0) {
        estimatedBytes = est.usage;
      }
    } catch {
      // Gunakan jumlah kategori sebagai fallback
    }
  }

  return {
    mushafPages,
    mushaf15Pages,
    surahs,
    tafsirKemenag,
    offlineAudioCount,
    textBytes,
    tafsirBytes,
    audioBytes,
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
