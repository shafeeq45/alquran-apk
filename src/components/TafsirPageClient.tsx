"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { resolveAyahPage } from "@/lib/mushaf";
import { getSurahDetail, type SurahSummary } from "@/lib/quran";
import {
  getStoredTafsirSource,
  saveTafsirSource,
  subscribeStorage,
} from "@/lib/storage";
import {
  fetchSurahTafsir,
  getCachedSurahTafsir,
  getTafsirSourceMeta,
  splitTafsirParagraphs,
  TAFSIR_SOURCES,
  type SurahTafsir,
  type TafsirSourceId,
} from "@/lib/tafsir";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";
import MobileBottomNav from "./MobileBottomNav";
import ThemeToggle from "./ThemeToggle";

const TAFSIR_PICKER_GROUPS: CustomPickerGroup[] = [
  {
    label: "Bahasa Indonesia",
    accent: "emerald",
    options: TAFSIR_SOURCES.filter((s) => s.lang === "ID").map((s) => ({
      id: s.id,
      label: s.label,
      badge: "ID",
    })),
  },
  {
    label: "Bahasa Inggris",
    accent: "sky",
    options: TAFSIR_SOURCES.filter((s) => s.lang === "EN").map((s) => ({
      id: s.id,
      label: s.label.replace(/\s*\(EN\)$/, ""),
      badge: "EN",
    })),
  },
  {
    label: "Bahasa Arab",
    accent: "amber",
    options: TAFSIR_SOURCES.filter((s) => s.lang === "AR").map((s) => ({
      id: s.id,
      label: s.label.replace(/\s*\(AR\)$/, ""),
      badge: "AR",
    })),
  },
];

interface TafsirPageClientProps {
  surahs: SurahSummary[];
}

export default function TafsirPageClient({ surahs }: TafsirPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawSurat = Number(searchParams.get("surat"));
  const surahNumber =
    Number.isInteger(rawSurat) && rawSurat >= 1 && rawSurat <= 114
      ? rawSurat
      : 1;
  const rawAyatParam = Number(searchParams.get("ayat"));
  const initialAyat =
    Number.isInteger(rawAyatParam) && rawAyatParam >= 1 ? rawAyatParam : null;

  const storedSourceId = useSyncExternalStore(
    subscribeStorage,
    getStoredTafsirSource,
    () => "kemenag-id"
  );
  const sourceMeta = getTafsirSourceMeta(storedSourceId);
  const sourceId: TafsirSourceId = sourceMeta.id;

  // Langkah 1: Pilih surat & ayat (selectedAyat === null -> tampilkan grid nomor ayat)
  // Langkah 2: Fokus baca 1 ayat (selectedAyat !== null -> tampilkan 1 tafsir ayat)
  const [selectedAyat, setSelectedAyat] = useState<number | null>(initialAyat);
  const [tafsirData, setTafsirData] = useState<SurahTafsir | null>(() =>
    getCachedSurahTafsir(surahNumber, sourceId)
  );
  const [arabicMap, setArabicMap] = useState<Record<number, string>>({});
  const [translationMap, setTranslationMap] = useState<Record<number, string>>(
    {}
  );
  const [showArabic, setShowArabic] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jumpAyat, setJumpAyat] = useState("");
  const [surahSearch, setSurahSearch] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [openingMushaf, setOpeningMushaf] = useState(false);

  const activeSurahMeta = surahs.find((s) => s.nomor === surahNumber);
  const totalAyat = activeSurahMeta?.jumlahAyat ?? tafsirData?.tafsir.length ?? 7;

  // Muat teks Arab & terjemahan resmi Indonesia dari equran.id v2
  useEffect(() => {
    let cancelled = false;
    getSurahDetail(surahNumber)
      .then((detail) => {
        if (cancelled) return;
        const aMap: Record<number, string> = {};
        const tMap: Record<number, string> = {};
        for (const a of detail.ayat) {
          aMap[a.nomorAyat] = a.teksArab;
          tMap[a.nomorAyat] = a.teksIndonesia;
        }
        setArabicMap(aMap);
        setTranslationMap(tMap);
      })
      .catch(() => {
        // Tafsir tetap bisa ditampilkan
      });

    return () => {
      cancelled = true;
    };
  }, [surahNumber]);

  // Muat tafsir per kombinasi (sourceId, surahNumber)
  useEffect(() => {
    if (selectedAyat === null) return;
    const cached = getCachedSurahTafsir(surahNumber, sourceId);
    if (cached) {
      let cancelled = false;
      const t = window.setTimeout(() => {
        if (!cancelled) {
          setTafsirData(cached);
          setError(null);
          setLoading(false);
        }
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
      };
    }

    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchSurahTafsir(surahNumber, sourceId);
        if (!cancelled) {
          setTafsirData(res);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat tafsir. Periksa koneksi internet Anda."
          );
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [surahNumber, sourceId, selectedAyat]);

  const handleSelectSurah = (nomor: number) => {
    setShowPicker(false);
    setSurahSearch("");
    setSelectedAyat(null);
    setTafsirData(getCachedSurahTafsir(nomor, sourceId));
    setError(null);
    router.replace(`/tafsir?surat=${nomor}`, { scroll: true });
  };

  const handleSelectSource = (nextSource: TafsirSourceId) => {
    saveTafsirSource(nextSource);
    const cached = getCachedSurahTafsir(surahNumber, nextSource);
    setTafsirData(cached);
    setLoading(cached === null && selectedAyat !== null);
    setError(null);
  };

  const handleSelectAyat = (ayatNum: number) => {
    setSelectedAyat(ayatNum);
    setError(null);
    router.replace(`/tafsir?surat=${surahNumber}&ayat=${ayatNum}`, {
      scroll: false,
    });
  };

  const handleJumpAyat = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpAyat);
    if (Number.isInteger(num) && num >= 1 && num <= totalAyat) {
      handleSelectAyat(num);
      setJumpAyat("");
    }
  };

  const filteredSurahs = surahSearch.trim()
    ? surahs.filter(
        (s) =>
          s.namaLatin.toLowerCase().includes(surahSearch.toLowerCase()) ||
          s.arti.toLowerCase().includes(surahSearch.toLowerCase()) ||
          String(s.nomor) === surahSearch.trim()
      )
    : surahs;

  const activeTafsirText =
    selectedAyat !== null &&
    tafsirData &&
    tafsirData.nomor === surahNumber &&
    tafsirData.sourceId === sourceId
      ? tafsirData.tafsir.find((t) => t.ayat === selectedAyat)?.teks ?? null
      : null;

  const paragraphs = activeTafsirText
    ? splitTafsirParagraphs(activeTafsirText)
    : [];

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-[#f1f0ea] dark:hover:bg-white/10"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Tafsir Al-Qur&apos;an
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pt-4">
        {/* Panel Pemilihan Surat & Sumber Tafsir */}
        <section className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
          {/* Pilih Surat + Lompat Ayat */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="flex min-w-[180px] flex-1 items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-left text-xs font-semibold text-slate-800 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
            >
              <span className="truncate">
                {surahNumber}. {activeSurahMeta?.namaLatin ?? "Pilih Surat"} (
                {totalAyat} ayat)
              </span>
              <span className="ml-2 text-slate-400">▾</span>
            </button>

            <form onSubmit={handleJumpAyat} className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={totalAyat}
                value={jumpAyat}
                onChange={(e) => setJumpAyat(e.target.value)}
                placeholder="Ayat"
                aria-label="Lompat ke nomor ayat"
                className="w-16 rounded-xl border border-stone-200 bg-stone-50 px-2 py-2 text-center text-xs font-semibold outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Buka
              </button>
            </form>
          </div>

          {showPicker && (
            <div className="space-y-2 border-t border-stone-200/70 pt-2.5 dark:border-white/[0.06]">
              <input
                type="search"
                value={surahSearch}
                onChange={(e) => setSurahSearch(e.target.value)}
                placeholder="Cari surat (nama atau nomor 1–114)..."
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
              />
              <div className="max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200/70 dark:divide-white/[0.06] dark:border-white/[0.08]">
                {filteredSurahs.map((s) => (
                  <button
                    key={s.nomor}
                    type="button"
                    onClick={() => handleSelectSurah(s.nomor)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-teal-500/10 ${
                      s.nomor === surahNumber
                        ? "bg-teal-500/10 font-bold text-teal-700 dark:text-teal-300"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <span>
                      {s.nomor}. {s.namaLatin} ({s.arti})
                    </span>
                    <span className="font-arabic text-base text-teal-700 dark:text-teal-400">
                      {s.nama}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Pemilih Sumber Tafsir (CustomPicker 3 grup warna jelas) */}
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-2.5 dark:border-white/[0.06]">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Sumber Tafsir:
            </span>
            <div className="min-w-[200px] flex-1">
              <CustomPicker
                value={sourceId}
                onChange={(id) => handleSelectSource(id as TafsirSourceId)}
                groups={TAFSIR_PICKER_GROUPS}
                ariaLabel="Pilih Sumber Tafsir"
                title="Sumber Tafsir"
              />
            </div>
          </div>
        </section>

        {/* LANGKAH 1: Grid Nomor Ayat (saat belum ada ayat dipilih) */}
        {selectedAyat === null ? (
          <section className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Pilih Ayat — {activeSurahMeta?.namaLatin ?? `Surat ${surahNumber}`}
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalAyat} ayat
              </span>
            </div>

            <div className="grid max-h-[55vh] grid-cols-5 gap-2 overflow-y-auto pr-1 sm:grid-cols-8">
              {Array.from({ length: totalAyat }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleSelectAyat(num)}
                  className="rounded-xl border border-stone-200 bg-stone-50 py-2.5 text-xs font-semibold text-slate-800 transition hover:border-teal-500 hover:bg-teal-500/10 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea] dark:hover:border-teal-400 dark:hover:text-teal-300"
                >
                  {num}
                </button>
              ))}
            </div>
          </section>
        ) : (
          /* LANGKAH 2: Area Baca Fokus (1 Ayat Aktif) */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedAyat(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
              >
                &larr; Pilih Ayat Lain
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowArabic((v) => !v)}
                  className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                >
                  Arab: {showArabic ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (openingMushaf) return;
                    setOpeningMushaf(true);
                    try {
                      const page = await resolveAyahPage(
                        surahNumber,
                        selectedAyat
                      );
                      router.push(
                        `/halaman/${page}?s=${surahNumber}&a=${selectedAyat}`
                      );
                    } catch {
                      router.push(
                        `/surat/${surahNumber}?ayat=${selectedAyat}`
                      );
                    } finally {
                      setOpeningMushaf(false);
                    }
                  }}
                  disabled={openingMushaf}
                  className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                >
                  {openingMushaf ? "..." : "Mushaf"}
                </button>
                <Link
                  href={`/surat/${surahNumber}?ayat=${selectedAyat}`}
                  className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                >
                  Audio
                </Link>
              </div>
            </div>

            <article className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-6 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 pb-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.06]">
                <h2 className="text-sm font-bold text-teal-700 dark:text-teal-400">
                  QS. {activeSurahMeta?.namaLatin ?? `Surat ${surahNumber}`}:{" "}
                  {selectedAyat}
                </h2>
                <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                  {sourceMeta.label} [{sourceMeta.lang}]
                </span>
              </div>

              {showArabic && arabicMap[selectedAyat] && (
                <p
                  lang="ar"
                  dir="rtl"
                  className="font-arabic mb-3 text-right text-2xl leading-[2.3] text-slate-900 sm:text-3xl sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                >
                  {arabicMap[selectedAyat]}
                </p>
              )}

              {translationMap[selectedAyat] && (
                <p className="mb-4 border-b border-stone-200/70 pb-3 text-xs leading-relaxed text-slate-600 italic sepia:border-[#d8cbb0] sepia:text-[#4a3e31] dark:border-white/[0.06] dark:text-slate-300">
                  &ldquo;{translationMap[selectedAyat]}&rdquo;
                </p>
              )}

              {loading ? (
                <div className="space-y-2.5">
                  <div className="h-4 w-full animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
                  <div className="h-4 w-full animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
                </div>
              ) : error ? (
                <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                  {error}
                </p>
              ) : paragraphs.length > 0 ? (
                <div
                  dir={sourceMeta.lang === "AR" ? "rtl" : "ltr"}
                  className={`space-y-3 text-sm leading-relaxed text-slate-700 sepia:text-[#3b2f24] dark:text-slate-300 ${
                    sourceMeta.lang === "AR" ? "font-arabic text-xl leading-[2.1]" : ""
                  }`}
                >
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Tafsir untuk ayat ini belum tersedia pada sumber ini.
                </p>
              )}
            </article>

            {/* Navigasi Ayat Sebelumnya / Berikutnya */}
            <nav
              aria-label="Navigasi ayat tafsir"
              className="flex items-center justify-between gap-2"
            >
              <button
                type="button"
                disabled={selectedAyat <= 1}
                onClick={() => handleSelectAyat(selectedAyat - 1)}
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500/40 disabled:opacity-40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
              >
                &larr; Ayat Sebelumnya
              </button>

              <button
                type="button"
                disabled={selectedAyat >= totalAyat}
                onClick={() => handleSelectAyat(selectedAyat + 1)}
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500/40 disabled:opacity-40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
              >
                Ayat Berikutnya &rarr;
              </button>
            </nav>

            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
              {sourceMeta.label} [{sourceMeta.lang}]
            </p>
          </section>
        )}
      </main>

      <MobileBottomNav active="quran" />
    </div>
  );
}
