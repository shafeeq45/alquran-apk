"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  fetchMushafPage,
  getCachedMushafPage,
  type MushafPageData,
} from "@/lib/mushaf";
import {
  getStoredArabicSize,
  getStoredLastMushafPage,
  getStoredTheme,
  saveArabicSize,
  saveLastMushafPage,
  saveTheme,
  subscribeStorage,
  type ArabicFontSize,
  type ThemeMode,
} from "@/lib/storage";
import { applyThemeClass } from "./ThemeToggle";

interface MushafPageClientProps {
  page: number;
}

const ARABIC_SIZE_CLASSES: Record<ArabicFontSize, string> = {
  sm: "text-2xl leading-[2.3]",
  md: "text-3xl sm:text-[2.15rem] leading-[2.45]",
  lg: "text-[2.1rem] sm:text-[2.65rem] leading-[2.55]",
};

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
function toArabicDigits(num: number): string {
  return String(num)
    .split("")
    .map((ch) => ARABIC_DIGITS[Number(ch)] ?? ch)
    .join("");
}

function AyatOrnamentMarker({ number }: { number: number }) {
  const digits = toArabicDigits(number);
  return (
    <span className="mx-1.5 inline-flex h-[1.35em] w-[1.35em] translate-y-[0.08em] items-center justify-center align-middle">
      <svg
        viewBox="0 0 36 36"
        className="h-full w-full text-teal-600/80 sepia:text-amber-800/80 dark:text-teal-400/80"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="18" cy="18" r="14.5" stroke="currentColor" strokeWidth="1.4" />
        <circle
          cx="18"
          cy="18"
          r="11.5"
          stroke="currentColor"
          strokeWidth="0.8"
          strokeDasharray="2 2"
        />
        <text
          x="18"
          y="22.5"
          textAnchor="middle"
          fill="currentColor"
          fontSize={digits.length > 2 ? "11" : "13"}
          fontWeight="600"
        >
          {digits}
        </text>
      </svg>
    </span>
  );
}

export default function MushafPageClient({ page }: MushafPageClientProps) {
  const router = useRouter();
  const [data, setData] = useState<MushafPageData | null>(() =>
    getCachedMushafPage(page)
  );
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [jumpInput, setJumpInput] = useState(String(page));

  const arabicSize = useSyncExternalStore<ArabicFontSize>(
    subscribeStorage,
    getStoredArabicSize,
    () => "lg"
  );
  const currentTheme = useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    getStoredTheme,
    () => "dark"
  );
  const bookmarkedPage = useSyncExternalStore(
    subscribeStorage,
    getStoredLastMushafPage,
    () => 1
  );

  useEffect(() => {
    if (data && data.page === page) return;

    let cancelled = false;
    fetchMushafPage(page)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat halaman Mushaf. Periksa koneksi internet Anda."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page, retryToken, data]);

  // Prefetch next page lightly in background
  useEffect(() => {
    if (page < 604) {
      void fetchMushafPage(page + 1).catch(() => {});
    }
  }, [page]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput);
    if (Number.isInteger(num) && num >= 1 && num <= 604) {
      router.push(`/halaman/${num}`);
    }
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  const isBookmarked = bookmarkedPage === page;

  return (
    <div className="min-h-screen pb-20">
      {/* Header Tipis */}
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/quran?tab=halaman"
              aria-label="Kembali ke daftar halaman"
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
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Halaman {page}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => saveLastMushafPage(page)}
              aria-label="Tandai halaman ini"
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition ${
                isBookmarked
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "border-stone-200 text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:text-[#2b241c] dark:border-white/[0.08] dark:text-slate-300"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill={isBookmarked ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
              </svg>
              <span>{isBookmarked ? "Ditandai" : "Tandai"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Pengaturan Mushaf"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-slate-300 dark:hover:bg-white/10"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Sub-header Tipis: Nama Surat di Kiri, Juz di Kanan */}
        <div className="mx-auto flex max-w-3xl items-center justify-between border-t border-stone-200/70 px-4 py-1.5 text-[11px] font-medium text-slate-500 sepia:border-[#d8cbb0] sepia:text-[#6b5a48] dark:border-white/[0.06] dark:text-slate-400">
          <span>{data ? data.primarySurahName : "Memuat..."}</span>
          <span className="text-teal-700 dark:text-teal-400">
            {data ? `Juz ${data.juz}` : ""}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {loading && !data ? (
          <div className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-6 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="h-8 w-full animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
            <div className="h-8 w-5/6 animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
            <div className="h-8 w-full animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
          </div>
        ) : error && !data ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
            <p className="text-sm font-medium text-rose-600 dark:text-rose-300">
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setLoading(true);
                setData(null);
                setRetryToken((t) => t + 1);
              }}
              className="mt-3 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Coba Lagi
            </button>
          </div>
        ) : data ? (
          <section className="rounded-2xl border border-stone-200/80 bg-white px-4 py-6 shadow-xs sm:px-8 sm:py-8 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div
              lang="ar"
              dir="rtl"
              className={`font-arabic text-justify text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea] ${ARABIC_SIZE_CLASSES[arabicSize]}`}
            >
              {data.ayahs.map((ayah) => (
                <span key={ayah.globalNumber}>
                  {ayah.isSurahStart && (
                    <div className="my-5 block rounded-xl border border-teal-700/20 px-4 py-3 text-center dark:border-teal-400/20">
                      <p className="text-2xl leading-normal text-teal-700 dark:text-teal-400">
                        {ayah.surahArabicName}
                      </p>
                      <p className="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {ayah.surahLatinName} &bull; {ayah.revelationType}
                      </p>
                      {ayah.surahNumber !== 1 && ayah.surahNumber !== 9 && (
                        <p className="mt-2 border-t border-stone-200/60 pt-2 text-2xl leading-loose dark:border-white/[0.06]">
                          بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                        </p>
                      )}
                    </div>
                  )}
                  <span>
                    {ayah.text}
                    <AyatOrnamentMarker number={ayah.numberInSurah} />
                  </span>
                </span>
              ))}
            </div>
          </section>
        ) : null}

        {/* Navigasi Halaman Sebelumnya / Berikutnya + Lompat Halaman */}
        <nav
          aria-label="Navigasi halaman Mushaf"
          className="mt-5 flex flex-wrap items-center justify-between gap-2.5"
        >
          {page > 1 ? (
            <Link
              href={`/halaman/${page - 1}`}
              className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              &larr; Hal. {page - 1}
            </Link>
          ) : (
            <div />
          )}

          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={604}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              aria-label="Nomor halaman"
              className="w-16 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-center text-xs font-semibold outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-[#f1f0ea]"
            />
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Lompat
            </button>
          </form>

          {page < 604 ? (
            <Link
              href={`/halaman/${page + 1}`}
              className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              Hal. {page + 1} &rarr;
            </Link>
          ) : (
            <div />
          )}
        </nav>
      </main>

      {/* Modal Pengaturan Ukuran Arab & Tema */}
      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Mushaf"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Pengaturan Mushaf</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Tutup
              </button>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Ukuran Teks Arab
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "sm", label: "Kecil" },
                    { key: "md", label: "Sedang" },
                    { key: "lg", label: "Besar" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => saveArabicSize(opt.key)}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      arabicSize === opt.key
                        ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                        : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Tema Baca
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "dark", label: "Gelap Matte" },
                    { id: "sepia", label: "Kertas" },
                    { id: "light", label: "Terang" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTheme(t.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      currentTheme === t.id
                        ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                        : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
