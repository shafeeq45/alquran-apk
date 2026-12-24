export type QariKey = "01" | "02" | "03" | "04" | "05";

export const QARI_LIST: { id: QariKey; name: string }[] = [
  { id: "01", name: "Abdullah Al-Juhany" },
  { id: "02", name: "Abdul Muhsin Al-Qasim" },
  { id: "03", name: "Abdurrahman as-Sudais" },
  { id: "04", name: "Ibrahim Al-Dossari" },
  { id: "05", name: "Misyari Rasyid Al-Afasi" },
];

export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi: string;
  audioFull: Record<string, string>;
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

export async function getAllSurahs(): Promise<SurahSummary[]> {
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
  const res = await fetch(`${BASE_URL}/surat/${nomor}`, {
    next: { revalidate: 86400 },
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat surat nomor ${nomor} (${res.status})`);
  }
  const json: ApiResponse<SurahDetail> = await res.json();
  return json.data;
}
