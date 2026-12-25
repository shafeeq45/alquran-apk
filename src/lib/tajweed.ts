export interface TajweedSegment {
  text: string;
  colorClass?: string;
}

// Pemetaan kode resmi markup api.alquran.cloud edisi `quran-tajweed`.
// Warna dipilih kalem (pastel di Gelap Matte, earthy kontras di Kertas/Terang)
// tanpa margin/padding/border agar sambungan huruf Arab & harakat tetap utuh.
const TAJWEED_CLASS_MAP: Record<string, string> = {
  // Huruf tidak dilafalkan / Hamzah wasl / Lam syamsiyyah (cukup sedikit redup)
  h: "text-stone-500 sepia:text-[#8c7b67] dark:text-[#96989b]",
  s: "text-stone-500 sepia:text-[#8c7b67] dark:text-[#96989b]",
  l: "text-stone-500 sepia:text-[#8c7b67] dark:text-[#96989b]",

  // Mad Normal (2 harakat) - earthy amber / pastel gold
  n: "text-[#9c6b1c] sepia:text-[#9a5f14] dark:text-[#dfc27d]",
  // Mad Jaiz / Permissible (2/4/6) - terracotta lembut
  p: "text-[#b85a2b] sepia:text-[#a84d22] dark:text-[#e5a07a]",
  o: "text-[#b85a2b] sepia:text-[#a84d22] dark:text-[#e5a07a]",
  // Mad Wajib / Lazim (4-6 harakat) - rose/crimson muted
  m: "text-[#9f2d3e] sepia:text-[#912636] dark:text-[#e28c96]",

  // Qalqalah (pantulan) - slate blue muted
  q: "text-[#22618c] sepia:text-[#1f567c] dark:text-[#7ebce0]",
  // Ghunnah (dengung nun/mim bertasydid) - sage teal
  g: "text-[#176f62] sepia:text-[#156155] dark:text-[#72c7b8]",
  // Ikhfa & Ikhfa Shafawi (samar) - olive emerald
  f: "text-[#3a7033] sepia:text-[#35632f] dark:text-[#90c988]",
  c: "text-[#3a7033] sepia:text-[#35632f] dark:text-[#90c988]",
  // Idgham Bighunnah & Idgham Shafawi (lebur berdengung) - plum muted
  a: "text-[#6f3f87] sepia:text-[#63367a] dark:text-[#c49be0]",
  w: "text-[#6f3f87] sepia:text-[#63367a] dark:text-[#c49be0]",
  // Idgham Bila Ghunnah (lebur tanpa dengung) - taupe slate
  u: "text-[#5f6b76] sepia:text-[#6c6459] dark:text-[#a7b2bd]",
  // Iqlab (ubah bunyi nun ke mim) - steel indigo
  i: "text-[#365493] sepia:text-[#2f4b85] dark:text-[#90abe0]",
};

// Legenda terpisah sesuai kode asli quran-tajweed
export const TAJWEED_LEGEND: { label: string; dot: string; desc: string }[] = [
  { label: "Ghunnah", dot: "bg-[#176f62] dark:bg-[#72c7b8]", desc: "Dengung (g)" },
  { label: "Ikhfa", dot: "bg-[#3a7033] dark:bg-[#90c988]", desc: "Samar (f, c)" },
  { label: "Idgham Bighunnah", dot: "bg-[#6f3f87] dark:bg-[#c49be0]", desc: "Lebur dengung (a, w)" },
  { label: "Idgham Bilaghunnah", dot: "bg-[#5f6b76] dark:bg-[#a7b2bd]", desc: "Tanpa dengung (u)" },
  { label: "Iqlab", dot: "bg-[#365493] dark:bg-[#90abe0]", desc: "Ubah bunyi (i)" },
  { label: "Qalqalah", dot: "bg-[#22618c] dark:bg-[#7ebce0]", desc: "Pantulan (q)" },
  { label: "Mad Panjang", dot: "bg-[#9f2d3e] dark:bg-[#e28c96]", desc: "4–6 harakat (m)" },
  { label: "Mad Jaiz / Arid", dot: "bg-[#b85a2b] dark:bg-[#e5a07a]", desc: "2–6 harakat (p, o)" },
  { label: "Mad Normal", dot: "bg-[#9c6b1c] dark:bg-[#dfc27d]", desc: "2 harakat (n)" },
  { label: "Tidak Dilafalkan", dot: "bg-stone-500 dark:bg-[#96989b]", desc: "Hamzah wasl / silent (h, l, s)" },
];

/**
 * Mem-parse markup resmi `[code[text]` atau `[code:id[text]` dari
 * endpoint `api.alquran.cloud/v1/page/{page}/quran-tajweed`.
 */
export function parseTajweedMarkup(input: string): TajweedSegment[] {
  const segments: TajweedSegment[] = [];
  let i = 0;
  let plain = "";

  const flushPlain = () => {
    if (plain) {
      segments.push({ text: plain });
      plain = "";
    }
  };

  while (i < input.length) {
    if (input[i] === "[") {
      const match = /^\[([a-z])(?::\d+)?\[/.exec(input.slice(i));
      if (match) {
        const code = match[1];
        const openLen = match[0].length;
        const closeIdx = input.indexOf("]", i + openLen);
        if (closeIdx !== -1) {
          flushPlain();
          const content = input.slice(i + openLen, closeIdx);
          segments.push({
            text: content,
            colorClass: TAJWEED_CLASS_MAP[code],
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }
    plain += input[i];
    i += 1;
  }

  flushPlain();
  return segments;
}

/**
 * Menghapus teks Bismillah di awal ayat 1 dari string tajweed (jika ada).
 */
export function stripTajweedBismillahPrefix(input: string): string {
  const cleaned = input.replace(/^\uFEFF/, "").trim();
  const m = cleaned.match(/رَّح(?:\[p\[ِي\]|ِی|ِي)مِ\s+/);
  if (m && m.index !== undefined && m.index < 90) {
    return cleaned.slice(m.index + m[0].length).trim();
  }
  return cleaned;
}

// Contoh resmi potongan ayat (Al-Fatihah: 1) untuk Pratinjau Langsung di /pengaturan
export const TAJWEED_PREVIEW_MARKUP =
  "بِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ [h:3[ٱ][l[ل]رَّح[p[ِي]مِ";
export const TAJWEED_PREVIEW_PLAIN = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ";

// Pemetaan nama kelas resmi `<rule class=...>` dari api.quran.com v4
// (`text_uthmani_tajweed`) ke palet warna kalem yang sama.
const QURAN_COM_CLASS_MAP: Record<string, string> = {
  ham_wasl: TAJWEED_CLASS_MAP.h,
  slnt: TAJWEED_CLASS_MAP.s,
  laam_shamsiyah: TAJWEED_CLASS_MAP.l,
  madda_normal: TAJWEED_CLASS_MAP.n,
  madda_permissible: TAJWEED_CLASS_MAP.p,
  madda_obligatory_monfasel: TAJWEED_CLASS_MAP.m,
  madda_obligatory_mottasel: TAJWEED_CLASS_MAP.m,
  madda_necessary: TAJWEED_CLASS_MAP.m,
  qalaqah: TAJWEED_CLASS_MAP.q,
  ghunnah: TAJWEED_CLASS_MAP.g,
  ikhafa: TAJWEED_CLASS_MAP.f,
  ikhafa_shafawi: TAJWEED_CLASS_MAP.c,
  idgham_ghunnah: TAJWEED_CLASS_MAP.a,
  idgham_shafawi: TAJWEED_CLASS_MAP.w,
  idgham_wo_ghunnah: TAJWEED_CLASS_MAP.u,
  idgham_mutajanisayn: TAJWEED_CLASS_MAP.u,
  idgham_mutaqaribayn: TAJWEED_CLASS_MAP.u,
  iqlab: TAJWEED_CLASS_MAP.i,
};

/**
 * Mem-parse markup resmi `<rule class=...>...</rule>` per kata dari
 * `api.quran.com/api/v4` (`text_uthmani_tajweed`), sekaligus menghapus
 * tag `<span class=end>...</span>` yang sudah diganti ornamen ayat.
 */
export function parseQuranComTajweed(input: string): TajweedSegment[] {
  const segments: TajweedSegment[] = [];
  const regex = /<rule\s+class=([^>\s]+)>([\s\S]*?)<\/rule>/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      const plain = input.slice(lastIdx, match.index).replace(/<[^>]+>/g, "");
      if (plain) segments.push({ text: plain });
    }
    const cls = match[1];
    const text = match[2].replace(/<[^>]+>/g, "");
    if (text) {
      segments.push({ text, colorClass: QURAN_COM_CLASS_MAP[cls] });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < input.length) {
    const plain = input.slice(lastIdx).replace(/<[^>]+>/g, "");
    if (plain) segments.push({ text: plain });
  }

  return segments;
}
