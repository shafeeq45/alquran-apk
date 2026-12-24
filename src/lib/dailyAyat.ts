import { formatLocalDateKey } from "./prayerTimes";
import { getSurahDetail } from "./quran";

export interface DailyAyatRef {
  nomorSurat: number;
  nomorAyat: number;
  tema: string;
}

export interface DailyAyatData {
  date: string;
  nomorSurat: number;
  namaLatin: string;
  nomorAyat: number;
  tema: string;
  teksArab: string;
  teksIndonesia: string;
}

export const CURATED_DAILY_AYAT_REFS: DailyAyatRef[] = [
  { nomorSurat: 94, nomorAyat: 5, tema: "Kemudahan setelah kesulitan" },
  { nomorSurat: 94, nomorAyat: 6, tema: "Janji pertolongan Allah" },
  { nomorSurat: 2, nomorAyat: 286, tema: "Batas kesanggupan hamba" },
  { nomorSurat: 13, nomorAyat: 28, tema: "Ketenangan hati dengan dzikir" },
  { nomorSurat: 65, nomorAyat: 3, tema: "Rezeki & tawakal" },
  { nomorSurat: 3, nomorAyat: 139, tema: "Jangan lemah & bersedih" },
  { nomorSurat: 9, nomorAyat: 51, tema: "Keyakinan pada ketetapan Allah" },
  { nomorSurat: 39, nomorAyat: 53, tema: "Luasnya rahmat & ampunan Allah" },
  { nomorSurat: 2, nomorAyat: 152, tema: "Mengingat & bersyukur" },
  { nomorSurat: 2, nomorAyat: 153, tema: "Sabar & sholat sebagai penolong" },
  { nomorSurat: 2, nomorAyat: 186, tema: "Kedekatan Allah pada hamba yang berdoa" },
  { nomorSurat: 3, nomorAyat: 159, tema: "Kelembutan hati & tawakal" },
  { nomorSurat: 3, nomorAyat: 173, tema: "Cukuplah Allah sebagai penolong" },
  { nomorSurat: 8, nomorAyat: 46, tema: "Kesabaran & kebersamaan" },
  { nomorSurat: 11, nomorAyat: 6, tema: "Jaminan rezeki setiap makhluk" },
  { nomorSurat: 14, nomorAyat: 7, tema: "Janji tambahan nikmat bagi yang bersyukur" },
  { nomorSurat: 16, nomorAyat: 97, tema: "Kehidupan yang baik bagi amal saleh" },
  { nomorSurat: 20, nomorAyat: 25, tema: "Doa kelapangan dada" },
  { nomorSurat: 21, nomorAyat: 87, tema: "Doa Nabi Yunus saat kesulitan" },
  { nomorSurat: 29, nomorAyat: 69, tema: "Petunjuk bagi yang bersungguh-sungguh" },
  { nomorSurat: 31, nomorAyat: 17, tema: "Keteguhan dalam amar ma'ruf & sabar" },
  { nomorSurat: 33, nomorAyat: 41, tema: "Perintah banyak berdzikir" },
  { nomorSurat: 39, nomorAyat: 10, tema: "Pahala tak terhingga bagi yang sabar" },
  { nomorSurat: 40, nomorAyat: 60, tema: "Perintah berdoa & janji dikabulkan" },
  { nomorSurat: 42, nomorAyat: 30, tema: "Pemaafan Allah atas banyak kesalahan" },
  { nomorSurat: 55, nomorAyat: 13, tema: "Mensyukuri nikmat Rabb" },
  { nomorSurat: 65, nomorAyat: 2, tema: "Jalan keluar bagi orang bertakwa" },
  { nomorSurat: 73, nomorAyat: 8, tema: "Ketekunan ibadah & tawakal" },
  { nomorSurat: 93, nomorAyat: 5, tema: "Pemberian Allah yang menenangkan" },
  { nomorSurat: 103, nomorAyat: 2, tema: "Nilai waktu & keimanan" },
];

const DAILY_AYAT_CACHE_KEY = "bilalquran_daily_ayat";

export function getDeterministicDailyRef(date: Date): DailyAyatRef {
  const dateKey = formatLocalDateKey(date);
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return CURATED_DAILY_AYAT_REFS[hash % CURATED_DAILY_AYAT_REFS.length];
}

export function getCachedDailyAyat(dateKey: string): DailyAyatData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DAILY_AYAT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyAyatData;
    if (parsed.date === dateKey && parsed.teksArab && parsed.teksIndonesia) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchDailyAyat(date: Date): Promise<DailyAyatData> {
  const dateKey = formatLocalDateKey(date);
  const cached = getCachedDailyAyat(dateKey);
  if (cached) return cached;

  const ref = getDeterministicDailyRef(date);
  const surah = await getSurahDetail(ref.nomorSurat);
  const found =
    surah.ayat.find((a) => a.nomorAyat === ref.nomorAyat) ?? surah.ayat[0];

  const data: DailyAyatData = {
    date: dateKey,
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
