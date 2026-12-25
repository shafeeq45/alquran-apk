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

// Format ringkas di IndexedDB (~8–9 KB/halaman vs 52 KB mentah)
interface CompactMushaf15Record {
  v: 2;
  p: number; // page
  j: number; // juz
  s: number; // primarySurahNumber
  // [lineNumber, words: [id, text, isEnd(0|1), surahNumber, ayahNumber, tajweedText?][], startsSurahNumber?]
  l: [number, [number, string, 0 | 1, number, number, string?][], number?][];
}

function packCompact(data: Mushaf15PageData): CompactMushaf15Record {
  return {
    v: 2,
    p: data.page,
    j: data.juz,
    s: data.primarySurahNumber,
    l: data.lines.map((line) => [
      line.lineNumber,
      line.words.map((w) =>
        w.tajweedText
          ? [w.id, w.text, w.charType === "end" ? 1 : 0, w.surahNumber, w.ayahNumber, w.tajweedText]
          : [w.id, w.text, w.charType === "end" ? 1 : 0, w.surahNumber, w.ayahNumber]
      ),
      line.startsSurah?.surahNumber,
    ]),
  };
}

function unpackCompact(raw: CompactMushaf15Record | Mushaf15PageData): Mushaf15PageData | null {
  if ("v" in raw && raw.v === 2 && Array.isArray(raw.l)) {
    return {
      page: raw.p,
      juz: raw.j,
      primarySurahNumber: raw.s,
      primarySurahName: getOfficialSurahName(raw.s, `Surah ${raw.s}`),
      lines: raw.l.map(([lineNumber, words, startNum]) => ({
        lineNumber,
        words: words.map(([id, text, isEnd, surahNumber, ayahNumber, tajweedText]) => ({
          id,
          text,
          tajweedText,
          charType: isEnd === 1 ? "end" : "word",
          surahNumber,
          ayahNumber,
          verseKey: `${surahNumber}:${ayahNumber}`,
        })),
        startsSurah: startNum
          ? {
              surahNumber: startNum,
              surahName: getOfficialSurahName(startNum, `Surah ${startNum}`),
              revelationType: "",
              showBismillah: startNum !== 1 && startNum !== 9,
            }
          : undefined,
      })),
    };
  }
  if ("page" in raw && Array.isArray(raw.lines)) {
    return raw;
  }
  return null;
}

const memoryCache = new Map<number, Mushaf15PageData>();
const STORAGE_PREFIX = "bilalquran_m15_v2_p_";
let bundled15Promise: Promise<Record<string, CompactMushaf15Record> | null> | null =
  null;

function loadBundledMushaf15(): Promise<Record<string, CompactMushaf15Record> | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!bundled15Promise) {
    bundled15Promise = fetch("/data/mushaf-15-lines.json")
      .then((r) =>
        r.ok ? (r.json() as Promise<Record<string, CompactMushaf15Record>>) : null
      )
      .catch(() => null);
  }
  return bundled15Promise;
}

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
 * Disimpan dalam format ringkas (~9 KB/halaman) di IndexedDB.
 */
export async function fetchMushaf15Page(
  page: number
): Promise<Mushaf15PageData> {
  const clamped = Math.max(1, Math.min(604, Math.round(page)));
  const cached = getCachedMushaf15Page(clamped);
  if (cached) return cached;

  // Sumber utama: paket statis lokal public/data/mushaf-15-lines.json (instan & 100% offline)
  const bundle = await loadBundledMushaf15();
  const fromBundle = bundle?.[String(clamped)];
  if (fromBundle) {
    const unpacked = unpackCompact(fromBundle);
    if (unpacked && unpacked.page === clamped) {
      memoryCache.set(clamped, unpacked);
      return unpacked;
    }
  }

  const idbRaw = await idbGet<CompactMushaf15Record | Mushaf15PageData>(
    "mushaf15Pages",
    clamped
  );
  if (idbRaw) {
    const unpacked = unpackCompact(idbRaw);
    if (unpacked && unpacked.page === clamped) {
      memoryCache.set(clamped, unpacked);
      return unpacked;
    }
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
  void idbSet("mushaf15Pages", clamped, packCompact(data));
  return data;
}
