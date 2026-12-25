import { idbGet, idbSet } from "./offlineDb";
import { getOfficialSurahName } from "./surahNames";

export interface MushafLineWord {
  id: number;
  text: string;
  tajweedText?: string;
  charType: string; // "word" | "end"
  surahNumber: number;
  ayahNumber: number;
  verseKey: string;
}

export interface MushafLine {
  lineNumber: number; // 1..15
  words: MushafLineWord[];
  startsSurah?: {
    surahNumber: number;
    surahName: string;
    revelationType: string;
    showBismillah: boolean;
  };
}

export interface Mushaf15PageData {
  page: number;
  juz: number;
  primarySurahNumber: number;
  primarySurahName: string;
  lines: MushafLine[];
}

const memoryCache = new Map<number, Mushaf15PageData>();
const STORAGE_PREFIX = "bilalquran_m15_v2_p_";

export function getCachedMushaf15Page(page: number): Mushaf15PageData | null {
  const mem = memoryCache.get(page);
  if (mem) return mem;

  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${page}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Mushaf15PageData;
    if (parsed && parsed.page === page && Array.isArray(parsed.lines)) {
      memoryCache.set(page, parsed);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Mengambil tata letak Mushaf Madinah 15 baris asli per halaman (1–604)
 * menggunakan metadata `line_number` resmi dari API publik Quran.com v4.
 */
export async function fetchMushaf15Page(
  page: number
): Promise<Mushaf15PageData> {
  const clamped = Math.max(1, Math.min(604, Math.round(page)));
  const cached = getCachedMushaf15Page(clamped);
  if (cached) return cached;

  const idbCached = await idbGet<Mushaf15PageData>("mushaf15Pages", clamped);
  if (idbCached && idbCached.page === clamped && Array.isArray(idbCached.lines)) {
    memoryCache.set(clamped, idbCached);
    return idbCached;
  }

  const res = await fetch(
    `https://api.quran.com/api/v4/verses/by_page/${clamped}?words=true&word_fields=text_uthmani,text_uthmani_tajweed,line_number,char_type_name&fields=chapter_id,verse_number,juz_number`
  );
  if (!res.ok) {
    throw new Error(`Gagal memuat data 15 baris halaman ${clamped} (${res.status}).`);
  }

  const json = (await res.json()) as {
    verses?: {
      chapter_id: number;
      verse_number: number;
      verse_key: string;
      juz_number: number;
      words?: {
        id: number;
        text_uthmani?: string;
        text_uthmani_tajweed?: string;
        text?: string;
        line_number?: number;
        char_type_name?: string;
      }[];
    }[];
  };

  const verses = json.verses;
  if (!Array.isArray(verses) || verses.length === 0) {
    throw new Error(`Data 15 baris halaman ${clamped} tidak tersedia.`);
  }

  const lineMap = new Map<number, MushafLineWord[]>();
  const surahStarts = new Map<
    number,
    { surahNumber: number; surahName: string; showBismillah: boolean }
  >();

  for (const v of verses) {
    const words = v.words ?? [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const ln = w.line_number;
      if (!ln || ln < 1 || ln > 15) continue;

      if (v.verse_number === 1 && i === 0) {
        // Catat awal surat tepat di baris sebelum ayat 1 (jika tersedia)
        surahStarts.set(ln, {
          surahNumber: v.chapter_id,
          surahName: getOfficialSurahName(v.chapter_id, `Surah ${v.chapter_id}`),
          showBismillah: v.chapter_id !== 1 && v.chapter_id !== 9,
        });
      }

      const list = lineMap.get(ln) ?? [];
      list.push({
        id: w.id,
        text: w.text_uthmani || w.text || "",
        tajweedText: w.text_uthmani_tajweed,
        charType: w.char_type_name || "word",
        surahNumber: v.chapter_id,
        ayahNumber: v.verse_number,
        verseKey: v.verse_key,
      });
      lineMap.set(ln, list);
    }
  }

  const sortedLineNumbers = [...lineMap.keys()].sort((a, b) => a - b);
  const lines: MushafLine[] = sortedLineNumbers.map((ln) => {
    const start = surahStarts.get(ln);
    return {
      lineNumber: ln,
      words: lineMap.get(ln) ?? [],
      startsSurah: start
        ? {
            surahNumber: start.surahNumber,
            surahName: start.surahName,
            revelationType: "",
            showBismillah: start.showBismillah,
          }
        : undefined,
    };
  });

  const first = verses[0];
  const data: Mushaf15PageData = {
    page: clamped,
    juz: first.juz_number,
    primarySurahNumber: first.chapter_id,
    primarySurahName: getOfficialSurahName(
      first.chapter_id,
      `Surah ${first.chapter_id}`
    ),
    lines,
  };

  memoryCache.set(clamped, data);
  void idbSet("mushaf15Pages", clamped, data);
  return data;
}
