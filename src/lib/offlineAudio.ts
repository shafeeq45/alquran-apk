import {
  idbClearStore,
  idbDelete,
  idbGet,
  idbGetAll,
  idbSet,
  requestPersistentStorage,
} from "./offlineDb";
import { getFullSurahAudioUrl, getQariMeta, QARI_LIST, type QariKey } from "./quran";
import { getOfficialSurahName } from "./surahNames";

export interface OfflineAudioMeta {
  key: string;
  qoriId: QariKey;
  qoriName: string;
  surahNumber: number;
  surahName: string;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: number;
}

export interface OfflineAudioRecord extends OfflineAudioMeta {
  blob: Blob;
}

export const OFFLINE_DOWNLOADABLE_QARIS = QARI_LIST.filter(
  (q) => q.supportsOfflineDownload
);

export function makeOfflineAudioKey(qoriId: QariKey, surahNumber: number): string {
  return `${qoriId}_${surahNumber}`;
}

export async function getOfflineAudio(
  qoriId: QariKey,
  surahNumber: number
): Promise<OfflineAudioRecord | null> {
  return idbGet<OfflineAudioRecord>(
    "offlineAudio",
    makeOfflineAudioKey(qoriId, surahNumber)
  );
}

export async function listOfflineAudioMeta(): Promise<OfflineAudioMeta[]> {
  const records = await idbGetAll<OfflineAudioRecord>("offlineAudio");
  return records
    .map((r) => ({
      key: r.key,
      qoriId: r.qoriId,
      qoriName: r.qoriName,
      surahNumber: r.surahNumber,
      surahName: r.surahName,
      sizeBytes: r.sizeBytes,
      mimeType: r.mimeType,
      downloadedAt: r.downloadedAt,
    }))
    .sort((a, b) => a.surahNumber - b.surahNumber || a.qoriName.localeCompare(b.qoriName));
}

export async function findOfflineAlternativesForSurah(
  surahNumber: number,
  excludeQoriId?: QariKey
): Promise<OfflineAudioMeta[]> {
  const all = await listOfflineAudioMeta();
  return all.filter(
    (item) => item.surahNumber === surahNumber && item.qoriId !== excludeQoriId
  );
}

export async function downloadAndSaveOfflineAudio(
  qoriId: QariKey,
  surahNumber: number,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<OfflineAudioMeta> {
  const meta = getQariMeta(qoriId);
  if (!meta.supportsOfflineDownload) {
    throw new Error(
      `${meta.name} belum mendukung simpan offline di browser (CORS). Pilih qori' mp3quran seperti Maher Al-Muaiqly atau Sa'ad Al-Ghamdi.`
    );
  }

  const url = getFullSurahAudioUrl(qoriId, surahNumber);
  if (!url) {
    throw new Error("URL audio tidak tersedia.");
  }

  await requestPersistentStorage();

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Gagal mengunduh audio (${res.status}).`);
  }

  const contentType = res.headers.get("content-type") || "audio/mpeg";
  const contentLength = Number(res.headers.get("content-length") || 0);

  let blob: Blob;
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        if (onProgress) onProgress(loaded, contentLength);
      }
    }
    blob = new Blob(chunks as BlobPart[], { type: contentType });
  } else {
    blob = await res.blob();
    if (onProgress) onProgress(blob.size, blob.size);
  }

  const key = makeOfflineAudioKey(qoriId, surahNumber);
  const record: OfflineAudioRecord = {
    key,
    qoriId,
    qoriName: meta.name,
    surahNumber,
    surahName: getOfficialSurahName(surahNumber, `Surat ${surahNumber}`),
    sizeBytes: blob.size,
    mimeType: blob.type || contentType,
    downloadedAt: Date.now(),
    blob,
  };

  const saved = await idbSet("offlineAudio", key, record);
  if (!saved) {
    throw new Error(
      "Gagal menyimpan audio ke penyimpanan lokal (ruang mungkin penuh)."
    );
  }

  return {
    key: record.key,
    qoriId: record.qoriId,
    qoriName: record.qoriName,
    surahNumber: record.surahNumber,
    surahName: record.surahName,
    sizeBytes: record.sizeBytes,
    mimeType: record.mimeType,
    downloadedAt: record.downloadedAt,
  };
}

export async function deleteOfflineAudio(
  qoriId: QariKey,
  surahNumber: number
): Promise<boolean> {
  return idbDelete("offlineAudio", makeOfflineAudioKey(qoriId, surahNumber));
}

export async function clearAllOfflineAudio(): Promise<boolean> {
  return idbClearStore("offlineAudio");
}
