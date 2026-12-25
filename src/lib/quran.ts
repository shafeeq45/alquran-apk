export type QariKey =
  | "01"
  | "02"
  | "03"
  | "04"
  | "05"
  | "06"
  | "mp3-maher"
  | "mp3-ghamdi"
  | "mp3-abdulbasit"
  | "mp3-hussary"
  | "mp3-minshawi"
  | "mp3-qatami"
  | "mp3-shatri";

export interface QariOption {
  id: QariKey;
  name: string;
  source: "equran" | "mp3quran";
  hasPerAyat: boolean;
  supportsOfflineDownload: boolean;
  server?: string;
  offlineServer?: string;
  everyayahFolder?: string;
}

// Semua 13 qori' memiliki URL MP3 surat penuh CORS-terbuka (ACAO: *, HTTP 200) di cdn.mp3quran.net
// sehingga seluruh qori' dapat diunduh langsung ke IndexedDB dalam aplikasi tanpa membuka browser.
export const QARI_LIST: QariOption[] = [
  {
    id: "05",
    name: "Misyari Rasyid Al-Afasi",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/",
  },
  {
    id: "06",
    name: "Yasser Al-Dosari",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/yasser-dosari/r1/",
  },
  {
    id: "03",
    name: "Abdurrahman as-Sudais",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/",
  },
  {
    id: "01",
    name: "Abdullah Al-Juhany",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/abdullah-juhani/r1/",
  },
  {
    id: "02",
    name: "Abdul Muhsin Al-Qasim",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/abdulmohsen-qasim/r1/",
  },
  {
    id: "04",
    name: "Ibrahim Al-Dossari",
    source: "equran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    offlineServer: "https://cdn.mp3quran.net/audio/ibrahim-dosari/r2/",
  },
  {
    id: "mp3-maher",
    name: "Maher Al-Muaiqly",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/maher-muaiqly/r1/",
    everyayahFolder: "MaherAlMuaiqly128kbps",
  },
  {
    id: "mp3-ghamdi",
    name: "Sa'ad Al-Ghamdi",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/saad-ghamdi/r1/",
    everyayahFolder: "Ghamadi_40kbps",
  },
  {
    id: "mp3-abdulbasit",
    name: "Abdul Basit Abdus Samad",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3/",
    everyayahFolder: "Abdul_Basit_Murattal_64kbps",
  },
  {
    id: "mp3-hussary",
    name: "Mahmoud Khalil Al-Hussary",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/mahmoud-husary/r1/",
    everyayahFolder: "Husary_64kbps",
  },
  {
    id: "mp3-minshawi",
    name: "Muhammad Siddiq Al-Minshawi",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/",
    everyayahFolder: "Minshawy_Murattal_128kbps",
  },
  {
    id: "mp3-qatami",
    name: "Nasser Al-Qatami",
    source: "mp3quran",
    hasPerAyat: true,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/nasser-qatami/r1/",
    everyayahFolder: "Nasser_Alqatami_128kbps",
  },
  {
    id: "mp3-shatri",
    name: "Abu Bakr Ash-Shatri",
    source: "mp3quran",
    hasPerAyat: false,
    supportsOfflineDownload: true,
    server: "https://cdn.mp3quran.net/audio/abubakr-shatri/r1/",
  },
];

export function getQariMeta(qariId: QariKey): QariOption {
  return QARI_LIST.find((q) => q.id === qariId) ?? QARI_LIST[0];
}

export function getFullSurahAudioUrl(
  qariId: QariKey,
  surahNumber: number,
  audioFullMap?: Record<string, string>
): string | undefined {
  const meta = getQariMeta(qariId);
  if (meta.source === "mp3quran" && meta.server) {
    return `${meta.server}${String(surahNumber).padStart(3, "0")}.mp3`;
  }
  if (!audioFullMap) return undefined;
  return audioFullMap[qariId] || audioFullMap["05"] || Object.values(audioFullMap)[0];
}

/**
 * URL MP3 surat penuh dengan header CORS terbuka (Access-Control-Allow-Origin: *)
 * untuk unduhan offline ke IndexedDB dalam aplikasi.
 */
export function getOfflineAudioDownloadUrl(
  qariId: QariKey,
  surahNumber: number
): string | undefined {
  const meta = getQariMeta(qariId);
  const base = meta.offlineServer ?? meta.server;
  if (!base) return undefined;
  return `${base}${String(surahNumber).padStart(3, "0")}.mp3`;
}

/**
 * Membersihkan simbol khusus Arabic Extended-A (U+08D3–U+08E1, tanda ruku' Kemenag)
 * & tanda titik akhir U+06D4 yang tampil kotak (□) di Scheherazade New/Amiri,
 * serta memberi spasi aman setelah tanda waqaf (U+06D6–U+06DC) yang menempel langsung
 * ke huruf berikutnya (mis. `الۤرٰ ۗتِلْكَ` di QS. Al-Hijr: 1) agar tidak overlap.
 */
export function sanitizeArabicText(text: string): string {
  return text
    .replace(/[\u08D3-\u08E1\u06D4]/g, "")
    .replace(/([\u06D6-\u06DC])(?=[\u0621-\u064A])/g, "$1 ")
    .replace(/\s+$/, "");
}

export interface ResolvedAyatAudio {
  url: string | undefined;
  actualQariName: string;
  usedFallback: boolean;
  requestedQariName: string;
}

export function resolveAyatAudio(
  qariId: QariKey,
  surahNumber: number,
  ayatNumber: number,
  ayatAudioMap: Record<string, string>,
  preferredFallbackId: QariKey = "05"
): ResolvedAyatAudio {
  const meta = getQariMeta(qariId);

  if (meta.source === "equran" && ayatAudioMap[qariId]) {
    return {
      url: ayatAudioMap[qariId],
      actualQariName: meta.name,
      usedFallback: false,
      requestedQariName: meta.name,
    };
  }

  if (meta.everyayahFolder) {
    const s = String(surahNumber).padStart(3, "0");
    const a = String(ayatNumber).padStart(3, "0");
    return {
      url: `https://everyayah.com/data/${meta.everyayahFolder}/${s}${a}.mp3`,
      actualQariName: meta.name,
      usedFallback: false,
      requestedQariName: meta.name,
    };
  }

  // Fallback jujur untuk qori' full-only (Abu Bakr Ash-Shatri)
  const fallbackMeta = getQariMeta(preferredFallbackId);
  const safeFallbackId = fallbackMeta.source === "equran" ? fallbackMeta.id : "05";
  const safeFallbackMeta = getQariMeta(safeFallbackId);
  return {
    url: ayatAudioMap[safeFallbackId] || ayatAudioMap["05"] || Object.values(ayatAudioMap)[0],
    actualQariName: safeFallbackMeta.name,
    usedFallback: true,
    requestedQariName: meta.name,
  };
}

export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi: string;
  audioFull: Record<string, string>;
  startPage?: number;
}

export interface Ayat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio: Record<string, string>;
}

export interface SurahNavInfo {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
}

export interface SurahDetail extends SurahSummary {
  ayat: Ayat[];
  suratSelanjutnya: SurahNavInfo | false;
  suratSebelumnya: SurahNavInfo | false;
}

interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

const BASE_URL = "https://equran.id/api/v2";

let clientSurahsMetaPromise: Promise<SurahSummary[] | null> | null = null;
let clientSurahsFullPromise: Promise<Record<string, SurahDetail> | null> | null =
  null;

function loadClientSurahsMeta(): Promise<SurahSummary[] | null> {
  if (!clientSurahsMetaPromise) {
    clientSurahsMetaPromise = fetch("/data/surahs-meta.json")
      .then((r) => (r.ok ? (r.json() as Promise<SurahSummary[]>) : null))
      .catch(() => null);
  }
  return clientSurahsMetaPromise;
}

function loadClientSurahsFull(): Promise<Record<string, SurahDetail> | null> {
  if (!clientSurahsFullPromise) {
    clientSurahsFullPromise = fetch("/data/surahs-full.json")
      .then((r) =>
        r.ok ? (r.json() as Promise<Record<string, SurahDetail>>) : null
      )
      .catch(() => null);
  }
  return clientSurahsFullPromise;
}

export async function getAllSurahs(): Promise<SurahSummary[]> {
  if (typeof window === "undefined") {
    try {
      const [{ readFile }, { join }] = await Promise.all([
        import("node:fs/promises"),
        import("node:path"),
      ]);
      const raw = await readFile(
        join(process.cwd(), "public", "data", "surahs-meta.json"),
        "utf8"
      );
      return JSON.parse(raw) as SurahSummary[];
    } catch {
      // Fallback ke API jika file belum ada
    }
  } else {
    const local = await loadClientSurahsMeta();
    if (local && local.length === 114) return local;
  }

  const res = await fetch(`${BASE_URL}/surat`, {
    next: { revalidate: 86400 },
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat daftar surat (${res.status})`);
  }
  const json: ApiResponse<SurahSummary[]> = await res.json();
  return json.data;
}

export async function getSurahDetail(nomor: number): Promise<SurahDetail> {
  if (typeof window === "undefined") {
    try {
      const [{ readFile }, { join }] = await Promise.all([
        import("node:fs/promises"),
        import("node:path"),
      ]);
      const raw = await readFile(
        join(process.cwd(), "public", "data", "surahs-full.json"),
        "utf8"
      );
      const map = JSON.parse(raw) as Record<string, SurahDetail>;
      if (map[String(nomor)]) return map[String(nomor)];
    } catch {
      // Fallback ke API
    }
  } else {
    const localMap = await loadClientSurahsFull();
    if (localMap && localMap[String(nomor)]) {
      return localMap[String(nomor)];
    }
    const { idbGet, idbSet } = await import("./offlineDb");
    const cached = await idbGet<SurahDetail>("surahs", nomor);
    if (cached && cached.nomor === nomor && Array.isArray(cached.ayat)) {
      return cached;
    }
    const res = await fetch(`${BASE_URL}/surat/${nomor}`);
    if (!res.ok) {
      throw new Error(`Gagal memuat surat nomor ${nomor} (${res.status})`);
    }
    const json: ApiResponse<SurahDetail> = await res.json();
    void idbSet("surahs", nomor, json.data);
    return json.data;
  }

  const res = await fetch(`${BASE_URL}/surat/${nomor}`, {
    next: { revalidate: 86400 },
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat surat nomor ${nomor} (${res.status})`);
  }
  const json: ApiResponse<SurahDetail> = await res.json();
  return json.data;
}
