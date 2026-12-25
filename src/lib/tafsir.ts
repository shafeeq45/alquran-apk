import { getOfficialSurahName } from "./surahNames";

export type TafsirSourceId =
  | "kemenag-id"
  | "mokhtasar-id"
  | "as-saadi-id"
  | "ibn-kathir-en"
  | "al-jalalayn-en"
  | "ibn-kathir-ar"
  | "al-jalalayn-ar"
  | "al-tabari-ar";

export interface TafsirSourceOption {
  id: TafsirSourceId;
  label: string;
  lang: "ID" | "EN" | "AR";
  provider: string;
}

// Semua sumber telah diverifikasi HTTP 200 & JSON valid (tidak kosong).
// Bahasa Indonesia diurutkan paling atas; Kemenag RI menjadi default.
export const TAFSIR_SOURCES: TafsirSourceOption[] = [
  { id: "kemenag-id", label: "Kemenag RI", lang: "ID", provider: "equran.id v2" },
  { id: "mokhtasar-id", label: "Al-Mukhtasar", lang: "ID", provider: "spa5k/tafsir_api" },
  { id: "as-saadi-id", label: "As-Sa'di", lang: "ID", provider: "spa5k/tafsir_api" },
  { id: "ibn-kathir-en", label: "Ibnu Katsir (EN)", lang: "EN", provider: "spa5k/tafsir_api" },
  { id: "al-jalalayn-en", label: "Al-Jalalain (EN)", lang: "EN", provider: "spa5k/tafsir_api" },
  { id: "ibn-kathir-ar", label: "تفسير ابن كثير (AR)", lang: "AR", provider: "spa5k/tafsir_api" },
  { id: "al-jalalayn-ar", label: "تفسير الجلالين (AR)", lang: "AR", provider: "spa5k/tafsir_api" },
  { id: "al-tabari-ar", label: "تفسير الطبري (AR)", lang: "AR", provider: "spa5k/tafsir_api" },
];

const SPA5K_SLUGS: Partial<Record<TafsirSourceId, string>> = {
  "mokhtasar-id": "indonesian-mokhtasar",
  "as-saadi-id": "id-tafsir-as-saadi",
  "ibn-kathir-en": "en-tafisr-ibn-kathir",
  "al-jalalayn-en": "en-al-jalalayn",
  "ibn-kathir-ar": "ar-tafsir-ibn-kathir",
  "al-jalalayn-ar": "ar-tafsir-al-jalalayn",
  "al-tabari-ar": "ar-tafsir-al-tabari",
};

export interface TafsirItem {
  ayat: number;
  teks: string;
}

export interface SurahTafsir {
  sourceId: TafsirSourceId;
  lang: "ID" | "EN" | "AR";
  nomor: number;
  namaLatin: string;
  tafsir: TafsirItem[];
}

export function getTafsirSourceMeta(sourceId: string): TafsirSourceOption {
  return TAFSIR_SOURCES.find((s) => s.id === sourceId) ?? TAFSIR_SOURCES[0];
}

const memoryCache = new Map<string, SurahTafsir>();
const STORAGE_PREFIX = "bilalquran_tafsir_v2_";

function makeCacheKey(sourceId: TafsirSourceId, nomor: number): string {
  return `${sourceId}_${nomor}`;
}

export function getCachedSurahTafsir(
  nomor: number,
  sourceId: TafsirSourceId = "kemenag-id"
): SurahTafsir | null {
  const key = makeCacheKey(sourceId, nomor);
  const mem = memoryCache.get(key);
  if (mem) return mem;

  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SurahTafsir;
    if (
      parsed &&
      parsed.nomor === nomor &&
      parsed.sourceId === sourceId &&
      Array.isArray(parsed.tafsir)
    ) {
      memoryCache.set(key, parsed);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchSurahTafsir(
  nomor: number,
  sourceId: TafsirSourceId = "kemenag-id"
): Promise<SurahTafsir> {
  const clamped = Math.max(1, Math.min(114, Math.round(nomor)));
  const cached = getCachedSurahTafsir(clamped, sourceId);
  if (cached) return cached;

  const meta = getTafsirSourceMeta(sourceId);
  let result: SurahTafsir;

  if (sourceId === "kemenag-id") {
    const res = await fetch(`https://equran.id/api/v2/tafsir/${clamped}`);
    if (!res.ok) {
      throw new Error(`Gagal memuat tafsir Kemenag RI (${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: { nomor: number; namaLatin: string; tafsir: TafsirItem[] };
    };
    if (!json.data || !Array.isArray(json.data.tafsir)) {
      throw new Error("Format tafsir Kemenag RI tidak valid.");
    }
    result = {
      sourceId,
      lang: "ID",
      nomor: clamped,
      namaLatin: getOfficialSurahName(clamped, json.data.namaLatin),
      tafsir: json.data.tafsir,
    };
  } else {
    const slug = SPA5K_SLUGS[sourceId];
    if (!slug) {
      throw new Error("Sumber tafsir tidak dikenal.");
    }
    const res = await fetch(
      `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${slug}/${clamped}.json`
    );
    if (!res.ok) {
      throw new Error(`Gagal memuat ${meta.label} (${res.status}).`);
    }
    const json = (await res.json()) as
      | { ayahs?: { ayah: number; text: string }[] }
      | { ayah: number; text: string }[];

    const rawList = Array.isArray(json)
      ? json
      : Array.isArray(json.ayahs)
      ? json.ayahs
      : null;

    if (!rawList || rawList.length === 0) {
      throw new Error(`Data ${meta.label} tidak tersedia untuk surat ini.`);
    }

    result = {
      sourceId,
      lang: meta.lang,
      nomor: clamped,
      namaLatin: getOfficialSurahName(clamped, `Surah ${clamped}`),
      tafsir: rawList.map((entry) => ({
        ayat: entry.ayah,
        teks: (entry.text ?? "").trim(),
      })),
    };
  }

  const key = makeCacheKey(sourceId, clamped);
  memoryCache.set(key, result);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${key}`,
        JSON.stringify(result)
      );
    } catch {
      // Abaikan jika kuota localStorage penuh
    }
  }
  return result;
}

export function splitTafsirParagraphs(teks: string): string[] {
  return teks
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}
