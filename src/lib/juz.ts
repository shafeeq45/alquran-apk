export interface JuzInfo {
  juz: number;
  startSurah: number;
  startSurahName: string;
  startAyat: number;
  endSurah: number;
  endSurahName: string;
  endAyat: number;
  note: string;
}

export const JUZ_LIST: JuzInfo[] = [
  { juz: 1, startSurah: 1, startSurahName: "Al-Fatihah", startAyat: 1, endSurah: 2, endSurahName: "Al-Baqarah", endAyat: 141, note: "Pembukaan Al-Qur'an & awal Al-Baqarah" },
  { juz: 2, startSurah: 2, startSurahName: "Al-Baqarah", startAyat: 142, endSurah: 2, endSurahName: "Al-Baqarah", endAyat: 252, note: "Sayaqul • Arah kiblat, puasa & hukum" },
  { juz: 3, startSurah: 2, startSurahName: "Al-Baqarah", startAyat: 253, endSurah: 3, endSurahName: "Ali 'Imran", endAyat: 92, note: "Tilkar-Rusul • Ayat Kursi & sedekah" },
  { juz: 4, startSurah: 3, startSurahName: "Ali 'Imran", startAyat: 93, endSurah: 4, endSurahName: "An-Nisa'", endAyat: 23, note: "Lan Tanalul-Birr • Ketaatan & keluarga" },
  { juz: 5, startSurah: 4, startSurahName: "An-Nisa'", startAyat: 24, endSurah: 4, endSurahName: "An-Nisa'", endAyat: 147, note: "Wal-Muhsanat • Keadilan & amanah" },
  { juz: 6, startSurah: 4, startSurahName: "An-Nisa'", startAyat: 148, endSurah: 5, endSurahName: "Al-Ma'idah", endAyat: 81, note: "La Yuhibbullah • Perjanjian & halal-haram" },
  { juz: 7, startSurah: 5, startSurahName: "Al-Ma'idah", startAyat: 82, endSurah: 6, endSurahName: "Al-An'am", endAyat: 110, note: "Wa Idza Sami'u • Tauhid & syukur" },
  { juz: 8, startSurah: 6, startSurahName: "Al-An'am", startAyat: 111, endSurah: 7, endSurahName: "Al-A'raf", endAyat: 87, note: "Walau Annana • Kisah para nabi terdahulu" },
  { juz: 9, startSurah: 7, startSurahName: "Al-A'raf", startAyat: 88, endSurah: 8, endSurahName: "Al-Anfal", endAyat: 40, note: "Qalal-Mala'u • Keteguhan iman & Perang Badar" },
  { juz: 10, startSurah: 8, startSurahName: "Al-Anfal", startAyat: 41, endSurah: 9, endSurahName: "At-Taubah", endAyat: 92, note: "Wa'lamu • Kesungguhan & taubat" },
  { juz: 11, startSurah: 9, startSurahName: "At-Taubah", startAyat: 93, endSurah: 11, endSurahName: "Hud", endAyat: 5, note: "Ya'tadzirun • Kisah Nabi Yunus & Nuh" },
  { juz: 12, startSurah: 11, startSurahName: "Hud", startAyat: 6, endSurah: 12, endSurahName: "Yusuf", endAyat: 52, note: "Wa Ma Min Dabbah • Rezeki & kisah Nabi Yusuf" },
  { juz: 13, startSurah: 12, startSurahName: "Yusuf", startAyat: 53, endSurah: 14, endSurahName: "Ibrahim", endAyat: 52, note: "Wa Ma Ubarri'u • Ketenangan hati & doa Ibrahim" },
  { juz: 14, startSurah: 15, startSurahName: "Al-Hijr", startAyat: 1, endSurah: 16, endSurahName: "An-Nahl", endAyat: 128, note: "Rubama • Penjagaan Al-Qur'an & nikmat Allah" },
  { juz: 15, startSurah: 17, startSurahName: "Al-Isra'", startAyat: 1, endSurah: 18, endSurahName: "Al-Kahf", endAyat: 74, note: "Subhanalladzi • Isra' Mi'raj & Ashabul Kahfi" },
  { juz: 16, startSurah: 18, startSurahName: "Al-Kahf", startAyat: 75, endSurah: 20, endSurahName: "Taha", endAyat: 135, note: "Qala Alam Aqul • Nabi Khidir, Maryam & Musa" },
  { juz: 17, startSurah: 21, startSurahName: "Al-Anbiya'", startAyat: 1, endSurah: 22, endSurahName: "Al-Hajj", endAyat: 78, note: "Iqtaraba • Doa para nabi & ibadah haji" },
  { juz: 18, startSurah: 23, startSurahName: "Al-Mu'minun", startAyat: 1, endSurah: 25, endSurahName: "Al-Furqan", endAyat: 20, note: "Qad Aflaha • Ciri mukmin & Ayat Cahaya" },
  { juz: 19, startSurah: 25, startSurahName: "Al-Furqan", startAyat: 21, endSurah: 27, endSurahName: "An-Naml", endAyat: 55, note: "Wa Qalalladzina • Ibadurrahman & Nabi Sulaiman" },
  { juz: 20, startSurah: 27, startSurahName: "An-Naml", startAyat: 56, endSurah: 29, endSurahName: "Al-'Ankabut", endAyat: 45, note: "Fama Kana • Kisah Qarun & ujian keimanan" },
  { juz: 21, startSurah: 29, startSurahName: "Al-'Ankabut", startAyat: 46, endSurah: 33, endSurahName: "Al-Ahzab", endAyat: 30, note: "Utlu Ma Uhiya • Nasihat Luqman & As-Sajdah" },
  { juz: 22, startSurah: 33, startSurahName: "Al-Ahzab", startAyat: 31, endSurah: 36, endSurahName: "Yasin", endAyat: 27, note: "Wa Man Yaqnut • Shalawat Nabi & awal Yasin" },
  { juz: 23, startSurah: 36, startSurahName: "Yasin", startAyat: 28, endSurah: 39, endSurahName: "Az-Zumar", endAyat: 31, note: "Wa Ma Anzalna • Kebesaran Allah & keikhlasan" },
  { juz: 24, startSurah: 39, startSurahName: "Az-Zumar", startAyat: 32, endSurah: 41, endSurahName: "Fussilat", endAyat: 46, note: "Faman Azhlamu • Harapan rahmat & istiqamah" },
  { juz: 25, startSurah: 41, startSurahName: "Fussilat", startAyat: 47, endSurah: 45, endSurahName: "Al-Jasiyah", endAyat: 37, note: "Ilaihi Yuraddu • Musyawarah & syukur" },
  { juz: 26, startSurah: 46, startSurahName: "Al-Ahqaf", startAyat: 1, endSurah: 51, endSurahName: "Az-Zariyat", endAyat: 30, note: "Ha Mim • Persaudaraan mukmin & Qaf" },
  { juz: 27, startSurah: 51, startSurahName: "Az-Zariyat", startAyat: 31, endSurah: 57, endSurahName: "Al-Hadid", endAyat: 29, note: "Qala Fama • Ar-Rahman, Al-Waqi'ah & Al-Hadid" },
  { juz: 28, startSurah: 58, startSurahName: "Al-Mujadalah", startAyat: 1, endSurah: 66, endSurahName: "At-Tahrim", endAyat: 12, note: "Qad Sami'allah • Al-Hasyr, Al-Jumu'ah & At-Tahrim" },
  { juz: 29, startSurah: 67, startSurahName: "Al-Mulk", startAyat: 1, endSurah: 77, endSurahName: "Al-Mursalat", endAyat: 50, note: "Tabarakalladzi • Al-Mulk, Al-Muzzammil & Al-Insan" },
  { juz: 30, startSurah: 78, startSurahName: "An-Naba'", startAyat: 1, endSurah: 114, endSurahName: "An-Nas", endAyat: 6, note: "Juz 'Amma • Surat-surat pendek" },
];

export function getJuzForSurahAndAyat(surahNumber: number, ayatNumber = 1): number {
  for (const j of JUZ_LIST) {
    const afterStart =
      surahNumber > j.startSurah ||
      (surahNumber === j.startSurah && ayatNumber >= j.startAyat);
    const beforeEnd =
      surahNumber < j.endSurah ||
      (surahNumber === j.endSurah && ayatNumber <= j.endAyat);
    if (afterStart && beforeEnd) {
      return j.juz;
    }
  }
  return 1;
}
