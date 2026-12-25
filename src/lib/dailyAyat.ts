import { formatLocalDateKey } from "./prayerTimes";
import { getSurahDetail } from "./quran";

export interface DailyAyatRef {
  nomorSurat: number;
  nomorAyat: number;
  tema: string;
}

export interface DailyAyatData {
  slotKey: string;
  nomorSurat: number;
  namaLatin: string;
  nomorAyat: number;
  tema: string;
  teksArab: string;
  teksIndonesia: string;
}

// 36 referensi kurasi valid (teks Arab & terjemahan diambil langsung dari equran.id v2)
export const CURATED_DAILY_AYAT_REFS: DailyAyatRef[] = [
  { nomorSurat: 94, nomorAyat: 5, tema: "Kemudahan setelah kesulitan" },
  { nomorSurat: 94, nomorAyat: 6, tema: "Janji pertolongan Allah" },
  { nomorSurat: 20, nomorAyat: 46, tema: "Allah senantiasa bersama hamba-Nya" },
  { nomorSurat: 13, nomorAyat: 28, tema: "Ketenangan hati dengan dzikir" },
  { nomorSurat: 65, nomorAyat: 3, tema: "Rezeki & tawakal" },
  { nomorSurat: 3, nomorAyat: 139, tema: "Jangan lemah & bersedih" },
  { nomorSurat: 9, nomorAyat: 51, tema: "Keyakinan pada ketetapan Allah" },
  { nomorSurat: 39, nomorAyat: 53, tema: "Luasnya rahmat & ampunan Allah" },
  { nomorSurat: 2, nomorAyat: 152, tema: "Mengingat & bersyukur" },
  { nomorSurat: 2, nomorAyat: 153, tema: "Sabar & sholat sebagai penolong" },
  { nomorSurat: 2, nomorAyat: 186, tema: "Kedekatan Allah pada yang berdoa" },
  { nomorSurat: 94, nomorAyat: 8, tema: "Hanya kepada Allah berharap" },
  { nomorSurat: 3, nomorAyat: 173, tema: "Cukuplah Allah sebagai penolong" },
  { nomorSurat: 8, nomorAyat: 46, tema: "Kesabaran & kebersamaan" },
  { nomorSurat: 11, nomorAyat: 6, tema: "Jaminan rezeki setiap makhluk" },
  { nomorSurat: 14, nomorAyat: 7, tema: "Tambahan nikmat bagi yang bersyukur" },
  { nomorSurat: 16, nomorAyat: 97, tema: "Kehidupan yang baik bagi amal saleh" },
  { nomorSurat: 20, nomorAyat: 25, tema: "Doa kelapangan dada" },
  { nomorSurat: 21, nomorAyat: 87, tema: "Doa Nabi Yunus saat kesulitan" },
  { nomorSurat: 29, nomorAyat: 69, tema: "Petunjuk bagi yang bersungguh-sungguh" },
  { nomorSurat: 31, nomorAyat: 17, tema: "Keteguhan & kesabaran" },
  { nomorSurat: 33, nomorAyat: 41, tema: "Perintah banyak berdzikir" },
  { nomorSurat: 39, nomorAyat: 10, tema: "Pahala tak terhingga bagi yang sabar" },
  { nomorSurat: 40, nomorAyat: 60, tema: "Perintah berdoa & janji dikabulkan" },
  { nomorSurat: 42, nomorAyat: 30, tema: "Pemaafan Allah atas banyak kesalahan" },
  { nomorSurat: 55, nomorAyat: 13, tema: "Mensyukuri nikmat Rabb" },
  { nomorSurat: 93, nomorAyat: 3, tema: "Allah tidak pernah meninggalkan" },
  { nomorSurat: 73, nomorAyat: 8, tema: "Ketekunan ibadah & tawakal" },
  { nomorSurat: 93, nomorAyat: 5, tema: "Pemberian Allah yang menenangkan" },
  { nomorSurat: 103, nomorAyat: 2, tema: "Nilai waktu & keimanan" },
  { nomorSurat: 2, nomorAyat: 216, tema: "Hikmah di balik takdir" },
  { nomorSurat: 3, nomorAyat: 200, tema: "Sabar & keteguhan iman" },
  { nomorSurat: 10, nomorAyat: 62, tema: "Tiada takut & sedih bagi wali Allah" },
  { nomorSurat: 12, nomorAyat: 87, tema: "Jangan berputus asa dari rahmat-Nya" },
  { nomorSurat: 28, nomorAyat: 77, tema: "Keseimbangan dunia & akhirat" },
  { nomorSurat: 41, nomorAyat: 30, tema: "Ketenangan bagi yang istiqamah" },
];

const DAILY_AYAT_CACHE_KEY = "bilalquran_daily_ayat_v3";

/**
 * Kunci slot deterministik yang berganti setiap 2 jam lokal (0, 2, 4, ..., 22).
 */
export function getTwoHourSlotKey(date: Date, hourOverride?: number): string {
  const dateKey = formatLocalDateKey(date);
  const hour = typeof hourOverride === "number" ? hourOverride : date.getHours();
  const block = Math.floor(hour / 2);
  return `${dateKey}_b${block}`;
}

export function getDeterministicAyatRef(slotKey: string): DailyAyatRef {
  let hash = 0;
  for (let i = 0; i < slotKey.length; i++) {
    hash = (hash * 31 + slotKey.charCodeAt(i)) >>> 0;
  }
  return CURATED_DAILY_AYAT_REFS[hash % CURATED_DAILY_AYAT_REFS.length];
}

export function getCachedDailyAyat(slotKey: string): DailyAyatData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DAILY_AYAT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyAyatData;
    if (
      parsed.slotKey === slotKey &&
      parsed.teksArab &&
      parsed.teksIndonesia
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchDailyAyat(slotKey: string): Promise<DailyAyatData> {
  const cached = getCachedDailyAyat(slotKey);
  if (cached) return cached;

  const ref = getDeterministicAyatRef(slotKey);
  const surah = await getSurahDetail(ref.nomorSurat);
  const found =
    surah.ayat.find((a) => a.nomorAyat === ref.nomorAyat) ?? surah.ayat[0];

  const data: DailyAyatData = {
    slotKey,
    nomorSurat: surah.nomor,
    namaLatin: surah.namaLatin,
    nomorAyat: found.nomorAyat,
    tema: ref.tema,
    teksArab: found.teksArab,
    teksIndonesia: found.teksIndonesia,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DAILY_AYAT_CACHE_KEY, JSON.stringify(data));
    } catch {
      // Abaikan error kuota storage
    }
  }

  return data;
}
