import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve(process.cwd(), "public", "data");
const BISMILLAH_PREFIX = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";

const SURAH_NAMES_ID = {
  1: "Al-Fatihah", 2: "Al-Baqarah", 3: "Ali 'Imran", 4: "An-Nisa'", 5: "Al-Ma'idah",
  6: "Al-An'am", 7: "Al-A'raf", 8: "Al-Anfal", 9: "At-Taubah", 10: "Yunus",
  11: "Hud", 12: "Yusuf", 13: "Ar-Ra'd", 14: "Ibrahim", 15: "Al-Hijr",
  16: "An-Nahl", 17: "Al-Isra'", 18: "Al-Kahf", 19: "Maryam", 20: "Taha",
  21: "Al-Anbiya'", 22: "Al-Hajj", 23: "Al-Mu'minun", 24: "An-Nur", 25: "Al-Furqan",
  26: "Asy-Syu'ara'", 27: "An-Naml", 28: "Al-Qasas", 29: "Al-'Ankabut", 30: "Ar-Rum",
  31: "Luqman", 32: "As-Sajdah", 33: "Al-Ahzab", 34: "Saba'", 35: "Fatir",
  36: "Yasin", 37: "As-Saffat", 38: "Sad", 39: "Az-Zumar", 40: "Gafir",
  41: "Fussilat", 42: "Asy-Syura", 43: "Az-Zukhruf", 44: "Ad-Dukhan", 45: "Al-Jasiyah",
  46: "Al-Ahqaf", 47: "Muhammad", 48: "Al-Fath", 49: "Al-Hujurat", 50: "Qaf",
  51: "Az-Zariyat", 52: "At-Tur", 53: "An-Najm", 54: "Al-Qamar", 55: "Ar-Rahman",
  56: "Al-Waqi'ah", 57: "Al-Hadid", 58: "Al-Mujadalah", 59: "Al-Hasyr", 60: "Al-Mumtahanah",
  61: "As-Saff", 62: "Al-Jumu'ah", 63: "Al-Munafiqun", 64: "At-Tagabun", 65: "At-Talaq",
  66: "At-Tahrim", 67: "Al-Mulk", 68: "Al-Qalam", 69: "Al-Haqqah", 70: "Al-Ma'arij",
  71: "Nuh", 72: "Al-Jinn", 73: "Al-Muzzammil", 74: "Al-Muddassir", 75: "Al-Qiyamah",
  76: "Al-Insan", 77: "Al-Mursalat", 78: "An-Naba'", 79: "An-Nazi'at", 80: "'Abasa",
  81: "At-Takwir", 82: "Al-Infitar", 83: "Al-Mutaffifin", 84: "Al-Insyiqaq", 85: "Al-Buruj",
  86: "At-Tariq", 87: "Al-A'la", 88: "Al-Gasyiyah", 89: "Al-Fajr", 90: "Al-Balad",
  91: "Asy-Syams", 92: "Al-Lail", 93: "Ad-Duha", 94: "Asy-Syarh", 95: "At-Tin",
  96: "Al-'Alaq", 97: "Al-Qadr", 98: "Al-Bayyinah", 99: "Az-Zalzalah", 100: "Al-'Adiyat",
  101: "Al-Qari'ah", 102: "At-Takasur", 103: "Al-'Asr", 104: "Al-Humazah", 105: "Al-Fil",
  106: "Quraisy", 107: "Al-Ma'un", 108: "Al-Kausar", 109: "Al-Kafirun", 110: "An-Nasr",
  111: "Al-Lahab", 112: "Al-Ikhlas", 113: "Al-Falaq", 114: "An-Nas",
};

async function fetchJsonRetry(url, retries = 4) {
  const delays = [500, 1200, 2500, 4500];
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, delays[i] ?? 3000));
      }
    }
  }
  throw new Error(`Failed ${url}: ${lastErr?.message}`);
}

async function writeCompactJson(filename, obj) {
  const fullPath = path.join(OUT_DIR, filename);
  const str = JSON.stringify(obj);
  await fs.writeFile(fullPath, str, "utf8");
  const rawBytes = Buffer.byteLength(str, "utf8");
  const gzBytes = zlib.gzipSync(str, { level: 9 }).length;
  console.log(
    `[OK] ${filename.padEnd(24)} raw: ${(rawBytes / 1024).toFixed(1)} KB | gzip: ${(gzBytes / 1024).toFixed(1)} KB`
  );
  return { rawBytes, gzBytes };
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  let totalRaw = 0;
  let totalGz = 0;

  // 1. Bulk 604 halaman Uthmani + startPage per surat
  console.log("1/3 Mengambil 604 halaman Mushaf dari api.alquran.cloud...");
  const bulk = await fetchJsonRetry("https://api.alquran.cloud/v1/quran/quran-uthmani");
  const bulkSurahs = bulk.data?.surahs;
  if (!Array.isArray(bulkSurahs) || bulkSurahs.length !== 114) {
    throw new Error(`Bulk surahs invalid: ${bulkSurahs?.length}`);
  }

  const surahStartPage = {};
  const pageMap = new Map();
  for (const s of bulkSurahs) {
    const officialName = SURAH_NAMES_ID[s.number] ?? s.englishName;
    const revType = s.revelationType === "Meccan" ? "Mekah" : "Madinah";
    for (const a of s.ayahs) {
      if (a.numberInSurah === 1) surahStartPage[s.number] = a.page;
      let cleanText = a.text.replace(/^\uFEFF/, "").trim();
      const isSurahStart = a.numberInSurah === 1;
      if (isSurahStart && s.number !== 1 && s.number !== 9 && cleanText.startsWith(BISMILLAH_PREFIX)) {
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

  if (pageMap.size !== 604) {
    throw new Error(`Halaman mushaf kurang dari 604: ${pageMap.size}`);
  }
  const mushaf604 = {};
  for (let p = 1; p <= 604; p++) {
    const ayahs = pageMap.get(p);
    if (!ayahs || ayahs.length === 0) throw new Error(`Halaman ${p} kosong!`);
    mushaf604[p] = {
      page: p,
      juz: ayahs[0].juz,
      primarySurahName: ayahs[0].surahLatinName,
      ayahs,
    };
  }
  const r1 = await writeCompactJson("mushaf-604.json", mushaf604);
  totalRaw += r1.rawBytes;
  totalGz += r1.gzBytes;

  // 2. 114 Surat dari equran.id v2 (ringkas tanpa deskripsi HTML panjang)
  console.log("2/3 Mengambil 114 surat (Arab, Latin, Terjemahan ID) dari equran.id v2...");
  const listRes = await fetchJsonRetry("https://equran.id/api/v2/surat");
  const surahsMeta = listRes.data.map((s) => ({
    nomor: s.nomor,
    nama: s.nama,
    namaLatin: SURAH_NAMES_ID[s.nomor] ?? s.namaLatin,
    jumlahAyat: s.jumlahAyat,
    tempatTurun: s.tempatTurun,
    arti: s.arti,
    deskripsi: "",
    audioFull: s.audioFull,
    startPage: surahStartPage[s.nomor] ?? 1,
  }));
  if (surahsMeta.length !== 114) {
    throw new Error(`Daftar surat bukan 114: ${surahsMeta.length}`);
  }
  const r2 = await writeCompactJson("surahs-meta.json", surahsMeta);
  totalRaw += r2.rawBytes;
  totalGz += r2.gzBytes;

  const surahsFull = {};
  for (let start = 1; start <= 114; start += 6) {
    const chunk = [];
    for (let n = start; n < start + 6 && n <= 114; n++) chunk.push(n);
    await Promise.all(
      chunk.map(async (n) => {
        const detail = (await fetchJsonRetry(`https://equran.id/api/v2/surat/${n}`)).data;
        surahsFull[n] = {
          nomor: detail.nomor,
          nama: detail.nama,
          namaLatin: SURAH_NAMES_ID[detail.nomor] ?? detail.namaLatin,
          jumlahAyat: detail.jumlahAyat,
          tempatTurun: detail.tempatTurun,
          arti: detail.arti,
          deskripsi: "",
          audioFull: detail.audioFull,
          ayat: detail.ayat.map((a) => ({
            nomorAyat: a.nomorAyat,
            teksArab: a.teksArab,
            teksLatin: a.teksLatin,
            teksIndonesia: a.teksIndonesia,
            audio: a.audio,
          })),
          suratSelanjutnya: detail.suratSelanjutnya,
          suratSebelumnya: detail.suratSebelumnya,
        };
      })
    );
    await new Promise((r) => setTimeout(r, 80));
  }
  if (Object.keys(surahsFull).length !== 114) {
    throw new Error(`Surah full kurang dari 114: ${Object.keys(surahsFull).length}`);
  }
  const r3 = await writeCompactJson("surahs-full.json", surahsFull);
  totalRaw += r3.rawBytes;
  totalGz += r3.gzBytes;

  // 3. 604 halaman 15 Baris Asli dari api.quran.com/api/v4 (format tuple super-ringkas)
  console.log("3/3 Mengambil 604 halaman 15 Baris Asli dari api.quran.com v4...");
  const mushaf15 = {};
  for (let start = 1; start <= 604; start += 10) {
    const chunk = [];
    for (let p = start; p < start + 10 && p <= 604; p++) chunk.push(p);
    await Promise.all(
      chunk.map(async (p) => {
        const json = await fetchJsonRetry(
          `https://api.quran.com/api/v4/verses/by_page/${p}?words=true&word_fields=text_uthmani,line_number,char_type_name&fields=chapter_id,verse_number,juz_number`
        );
        const verses = json.verses;
        if (!Array.isArray(verses) || verses.length === 0) {
          throw new Error(`15-baris halaman ${p} kosong`);
        }
        const lineMap = new Map();
        const surahStarts = new Map();
        for (const v of verses) {
          const words = v.words ?? [];
          for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const ln = w.line_number;
            if (!ln || ln < 1 || ln > 15) continue;
            if (v.verse_number === 1 && i === 0) {
              surahStarts.set(ln, v.chapter_id);
            }
            const list = lineMap.get(ln) ?? [];
            list.push([
              w.id,
              w.text_uthmani || w.text || "",
              w.char_type_name === "end" ? 1 : 0,
              v.chapter_id,
              v.verse_number,
            ]);
            lineMap.set(ln, list);
          }
        }
        const sorted = [...lineMap.keys()].sort((a, b) => a - b);
        const first = verses[0];
        mushaf15[p] = {
          v: 2,
          p,
          j: first.juz_number,
          s: first.chapter_id,
          l: sorted.map((ln) =>
            surahStarts.has(ln)
              ? [ln, lineMap.get(ln), surahStarts.get(ln)]
              : [ln, lineMap.get(ln)]
          ),
        };
      })
    );
    if (start % 100 === 1 || start + 10 > 604) {
      console.log(`   ...progres 15 baris: ${Math.min(start + 9, 604)}/604`);
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  for (let p = 1; p <= 604; p++) {
    if (!mushaf15[p]) throw new Error(`Halaman 15 baris ${p} tidak ditemukan!`);
  }
  const r4 = await writeCompactJson("mushaf-15-lines.json", mushaf15);
  totalRaw += r4.rawBytes;
  totalGz += r4.gzBytes;

  console.log(
    `\nSELESAI! 114/114 surat & 604/604 halaman terverifikasi.`
  );
  console.log(
    `TOTAL public/data/: raw ${(totalRaw / (1024 * 1024)).toFixed(2)} MB | gzip ${(totalGz / (1024 * 1024)).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error("BUNDLE GAGAL:", err);
  process.exit(1);
});
