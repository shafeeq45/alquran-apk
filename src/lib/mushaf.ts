import { idbGet, idbSet } from "./offlineDb";
import { getOfficialSurahName } from "./surahNames";
import { stripTajweedBismillahPrefix } from "./tajweed";

export interface MushafAyah {
  globalNumber: number;
  numberInSurah: number;
  text: string;
  tajweedText?: string;
  juz: number;
  surahNumber: number;
  surahArabicName: string;
  surahLatinName: string;
  revelationType: string;
  isSurahStart: boolean;
}

export interface MushafPageData {
  page: number;
  juz: number;
  primarySurahName: string;
  ayahs: MushafAyah[];
}

// Halaman awal tiap Juz pada Mushaf Madinah / Standar 604 Halaman
export const JUZ_START_PAGES: { juz: number; startPage: number; endPage: number }[] = [
  { juz: 1, startPage: 1, endPage: 21 },
  { juz: 2, startPage: 22, endPage: 41 },
  { juz: 3, startPage: 42, endPage: 61 },
  { juz: 4, startPage: 62, endPage: 81 },
  { juz: 5, startPage: 82, endPage: 101 },
  { juz: 6, startPage: 102, endPage: 121 },
  { juz: 7, startPage: 122, endPage: 141 },
  { juz: 8, startPage: 142, endPage: 161 },
  { juz: 9, startPage: 162, endPage: 181 },
  { juz: 10, startPage: 182, endPage: 201 },
  { juz: 11, startPage: 202, endPage: 221 },
  { juz: 12, startPage: 222, endPage: 241 },
  { juz: 13, startPage: 242, endPage: 261 },
  { juz: 14, startPage: 262, endPage: 281 },
  { juz: 15, startPage: 282, endPage: 301 },
  { juz: 16, startPage: 302, endPage: 321 },
  { juz: 17, startPage: 322, endPage: 341 },
  { juz: 18, startPage: 342, endPage: 361 },
  { juz: 19, startPage: 362, endPage: 381 },
  { juz: 20, startPage: 382, endPage: 401 },
  { juz: 21, startPage: 402, endPage: 421 },
  { juz: 22, startPage: 422, endPage: 441 },
  { juz: 23, startPage: 442, endPage: 461 },
  { juz: 24, startPage: 462, endPage: 481 },
  { juz: 25, startPage: 482, endPage: 501 },
  { juz: 26, startPage: 502, endPage: 521 },
  { juz: 27, startPage: 522, endPage: 541 },
  { juz: 28, startPage: 542, endPage: 561 },
  { juz: 29, startPage: 562, endPage: 581 },
  { juz: 30, startPage: 582, endPage: 604 },
];

export function getEstimatedJuzByPage(page: number): number {
  for (const item of JUZ_START_PAGES) {
    if (page >= item.startPage && page <= item.endPage) return item.juz;
  }
  return 1;
}

const memoryCache = new Map<number, MushafPageData>();
let bundled604Promise: Promise<Record<string, MushafPageData> | null> | null =
  null;

function loadBundledMushaf604(): Promise<Record<string, MushafPageData> | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!bundled604Promise) {
    bundled604Promise = fetch("/data/mushaf-604.json")
      .then((r) =>
        r.ok ? (r.json() as Promise<Record<string, MushafPageData>>) : null
      )
      .catch(() => null);
  }
  return bundled604Promise;
}
const STORAGE_PREFIX = "bilalquran_mushaf_p_";
const BISMILLAH_PREFIX = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";

export function getCachedMushafPage(page: number): MushafPageData | null {
  const mem = memoryCache.get(page);
  if (mem) return mem;

  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${page}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MushafPageData;
    if (parsed && parsed.page === page && Array.isArray(parsed.ayahs)) {
      const normalized: MushafPageData = {
        ...parsed,
        primarySurahName: parsed.ayahs[0]
          ? getOfficialSurahName(
              parsed.ayahs[0].surahNumber,
              parsed.primarySurahName
            )
          : parsed.primarySurahName,
        ayahs: parsed.ayahs.map((a) => ({
          ...a,
          surahLatinName: getOfficialSurahName(a.surahNumber, a.surahLatinName),
        })),
      };
      memoryCache.set(page, normalized);
      return normalized;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchMushafPage(page: number): Promise<MushafPageData> {
  const clamped = Math.max(1, Math.min(604, Math.round(page)));
  const cached = getCachedMushafPage(clamped);
  if (cached) return cached;

  // Sumber utama: paket statis lokal public/data/mushaf-604.json (instan & offline)
  const bundle = await loadBundledMushaf604();
  const fromBundle = bundle?.[String(clamped)];
  if (fromBundle && Array.isArray(fromBundle.ayahs)) {
    memoryCache.set(clamped, fromBundle);
    return fromBundle;
  }

  const idbCached = await idbGet<MushafPageData>("mushafPages", clamped);
  if (idbCached && idbCached.page === clamped && Array.isArray(idbCached.ayahs)) {
    memoryCache.set(clamped, idbCached);
    return idbCached;
  }

  const res = await fetch(
    `https://api.alquran.cloud/v1/page/${clamped}/quran-uthmani`
  );
  if (!res.ok) {
    throw new Error(`Gagal memuat halaman ${clamped} (${res.status}).`);
  }

  const json = (await res.json()) as {
    code: number;
    data?: {
      ayahs?: {
        number: number;
        text: string;
        numberInSurah: number;
        juz: number;
        surah: {
          number: number;
          name: string;
          englishName: string;
          revelationType: string;
        };
      }[];
    };
  };

  const rawAyahs = json.data?.ayahs;
  if (!Array.isArray(rawAyahs) || rawAyahs.length === 0) {
    throw new Error(`Data halaman ${clamped} tidak tersedia.`);
  }

  const ayahs: MushafAyah[] = rawAyahs.map((a) => {
    let cleanText = a.text.replace(/^\uFEFF/, "").trim();
    const isSurahStart = a.numberInSurah === 1;
    if (
      isSurahStart &&
      a.surah.number !== 1 &&
      a.surah.number !== 9 &&
      cleanText.startsWith(BISMILLAH_PREFIX)
    ) {
      cleanText = cleanText.slice(BISMILLAH_PREFIX.length).trim();
    }

    return {
      globalNumber: a.number,
      numberInSurah: a.numberInSurah,
      text: cleanText,
      juz: a.juz,
      surahNumber: a.surah.number,
      surahArabicName: a.surah.name,
      surahLatinName: getOfficialSurahName(
        a.surah.number,
        a.surah.englishName
      ),
      revelationType: a.surah.revelationType === "Meccan" ? "Mekah" : "Madinah",
      isSurahStart,
    };
  });

  const data: MushafPageData = {
    page: clamped,
    juz: ayahs[0].juz,
    primarySurahName: getOfficialSurahName(
      ayahs[0].surahNumber,
      ayahs[0].surahLatinName
    ),
    ayahs,
  };

  memoryCache.set(clamped, data);
  void idbSet("mushafPages", clamped, data);
  return data;
}

/**
 * Mengunduh seluruh 604 halaman Mushaf dalam 1 request tunggal
 * (https://api.alquran.cloud/v1/quran/quran-uthmani) untuk menghindari
 * rate-limit HTTP 429 pada request per-halaman.
 */
export async function downloadAllMushafPagesBulk(
  onProgress?: (savedCount: number, total: number) => void
): Promise<number> {
  const res = await fetch("https://api.alquran.cloud/v1/quran/quran-uthmani");
  if (!res.ok) {
    throw new Error(`Gagal memuat paket 604 halaman (${res.status}).`);
  }

  const json = (await res.json()) as {
    data?: {
      surahs?: {
        number: number;
        name: string;
        englishName: string;
        revelationType: string;
        ayahs: {
          number: number;
          text: string;
          numberInSurah: number;
          juz: number;
          page: number;
        }[];
      }[];
    };
  };

  const surahs = json.data?.surahs;
  if (!Array.isArray(surahs) || surahs.length < 114) {
    throw new Error("Data Al-Qur'an massal tidak lengkap.");
  }

  const pageMap = new Map<number, MushafAyah[]>();
  for (const s of surahs) {
    const officialName = getOfficialSurahName(s.number, s.englishName);
    const revType = s.revelationType === "Meccan" ? "Mekah" : "Madinah";
    for (const a of s.ayahs) {
      let cleanText = a.text.replace(/^\uFEFF/, "").trim();
      const isSurahStart = a.numberInSurah === 1;
      if (
        isSurahStart &&
        s.number !== 1 &&
        s.number !== 9 &&
        cleanText.startsWith(BISMILLAH_PREFIX)
      ) {
        cleanText = cleanText.slice(BISMILLAH_PREFIX.length).trim();
      }
      const list = pageMap.get(a.page) ?? [];
      list.push({
        globalNumber: a.number,
        numberInSurah: a.numberInSurah,
        text: cleanText,
        juz: a.juz,
        surahNumber: s.number,
        surahArabicName: s.name,
        surahLatinName: officialName,
        revelationType: revType,
        isSurahStart,
      });
      pageMap.set(a.page, list);
    }
  }

  let saved = 0;
  const total = pageMap.size;
  for (const [pageNum, ayahs] of pageMap.entries()) {
    if (ayahs.length === 0) continue;
    const pageData: MushafPageData = {
      page: pageNum,
      juz: ayahs[0].juz,
      primarySurahName: ayahs[0].surahLatinName,
      ayahs,
    };
    memoryCache.set(pageNum, pageData);
    await idbSet("mushafPages", pageNum, pageData);
    saved += 1;
    if (onProgress && (saved % 20 === 0 || saved === total)) {
      onProgress(saved, total);
    }
  }

  return saved;
}

const tajweedMemoryCache = new Map<number, Record<number, string>>();

/**
 * Mengambil markup resmi Tajwid dari api.alquran.cloud edisi `quran-tajweed`
 * per nomor global ayat untuk 1 halaman (1–604).
 */
export async function fetchMushafPageTajweedMap(
  page: number
): Promise<Record<number, string>> {
  const clamped = Math.max(1, Math.min(604, Math.round(page)));
  const mem = tajweedMemoryCache.get(clamped);
  if (mem) return mem;

  const idbCached = await idbGet<Record<number, string>>("tajweedPages", clamped);
  if (idbCached && typeof idbCached === "object") {
    tajweedMemoryCache.set(clamped, idbCached);
    return idbCached;
  }

  const res = await fetch(
    `https://api.alquran.cloud/v1/page/${clamped}/quran-tajweed`
  );
  if (!res.ok) {
    throw new Error(`Gagal memuat data tajwid halaman ${clamped}.`);
  }

  const json = (await res.json()) as {
    code: number;
    data?: {
      ayahs?: {
        number: number;
        numberInSurah: number;
        text: string;
        surah: { number: number };
      }[];
    };
  };

  const ayahs = json.data?.ayahs;
  if (!Array.isArray(ayahs) || ayahs.length === 0) {
    throw new Error("Format tajwid tidak tersedia.");
  }

  const map: Record<number, string> = {};
  for (const a of ayahs) {
    let t = a.text.replace(/^\uFEFF/, "").trim();
    if (a.numberInSurah === 1 && a.surah.number !== 1 && a.surah.number !== 9) {
      t = stripTajweedBismillahPrefix(t);
    }
    map[a.number] = t;
  }

  tajweedMemoryCache.set(clamped, map);
  void idbSet("tajweedPages", clamped, map);
  return map;
}

const surahTajweedMemCache = new Map<number, Record<number, string>>();

/**
 * Mengambil markup resmi Tajwid `quran-tajweed` per nomor ayat dalam surat
 * (key = `numberInSurah`) untuk halaman `/surat/[nomor]`.
 */
export async function fetchSurahTajweedMap(
  surahNumber: number
): Promise<Record<number, string>> {
  const clamped = Math.max(1, Math.min(114, Math.round(surahNumber)));
  const mem = surahTajweedMemCache.get(clamped);
  if (mem) return mem;

  const idbCached = await idbGet<Record<number, string>>(
    "tajweedSurahs",
    clamped
  );
  if (idbCached && typeof idbCached === "object") {
    surahTajweedMemCache.set(clamped, idbCached);
    return idbCached;
  }

  const res = await fetch(
    `https://api.alquran.cloud/v1/surah/${clamped}/quran-tajweed`
  );
  if (!res.ok) {
    throw new Error(`Gagal memuat data tajwid surat ${clamped}.`);
  }

  const json = (await res.json()) as {
    data?: {
      ayahs?: {
        numberInSurah: number;
        text: string;
      }[];
    };
  };

  const ayahs = json.data?.ayahs;
  if (!Array.isArray(ayahs) || ayahs.length === 0) {
    throw new Error("Format tajwid surat tidak tersedia.");
  }

  const map: Record<number, string> = {};
  for (const a of ayahs) {
    let t = a.text.replace(/^\uFEFF/, "").trim();
    if (a.numberInSurah === 1 && clamped !== 1 && clamped !== 9) {
      t = stripTajweedBismillahPrefix(t);
    }
    map[a.numberInSurah] = t;
  }

  surahTajweedMemCache.set(clamped, map);
  void idbSet("tajweedSurahs", clamped, map);
  return map;
}

const AYAH_PAGE_PREFIX = "bilalquran_ayah_page_";

/**
 * Mencari nomor halaman Mushaf (1–604) untuk sebuah ayat memakai indeks resmi
 * api.alquran.cloud (field `page`), lalu menyimpannya di localStorage.
 */
export async function resolveAyahPage(
  surahNumber: number,
  ayahNumber: number
): Promise<number> {
  const key = `${AYAH_PAGE_PREFIX}${surahNumber}_${ayahNumber}`;
  if (typeof window !== "undefined") {
    try {
      const cached = Number(window.localStorage.getItem(key));
      if (Number.isInteger(cached) && cached >= 1 && cached <= 604) {
        return cached;
      }
    } catch {
      // Abaikan error storage
    }
  }

  const res = await fetch(
    `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/quran-uthmani`
  );
  if (!res.ok) {
    throw new Error(`Gagal mencari halaman ayat (${res.status}).`);
  }
  const json = (await res.json()) as { data?: { page?: number } };
  const page = json.data?.page;
  if (typeof page !== "number" || page < 1 || page > 604) {
    throw new Error("Halaman ayat tidak ditemukan.");
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, String(page));
    } catch {
      // Abaikan jika kuota penuh
    }
  }
  return page;
}
