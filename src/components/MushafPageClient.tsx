"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  fetchMushafPage,
  fetchMushafPageTajweedMap,
  getCachedMushafPage,
  type MushafPageData,
} from "@/lib/mushaf";
import {
  getStoredArabicSize,
  getStoredLastMushafPage,
  getStoredShowTajweed,
  getStoredSwipeDirection,
  getStoredTheme,
  saveLastMushafPage,
  saveShowTajweed,
  saveSwipeDirection,
  saveTheme,
  subscribeStorage,
  type ArabicFontSize,
  type SwipeDirection,
  type ThemeMode,
} from "@/lib/storage";
import { parseTajweedMarkup, TAJWEED_LEGEND } from "@/lib/tajweed";
import ArabicFontSizeControl from "./ArabicFontSizeControl";
import { applyThemeClass } from "./ThemeToggle";

interface MushafPageClientProps {
  page: number;
}

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
function toArabicDigits(num: number): string {
  return String(num)
    .split("")
    .map((ch) => ARABIC_DIGITS[Number(ch)] ?? ch)
    .join("");
}

function getArabicLineHeight(px: number): number {
  if (px <= 16) return 2.25;
  if (px <= 22) return 2.35;
  if (px <= 30) return 2.4;
  return 2.45;
}

function AyatOrnamentMarker({ number }: { number: number }) {
  const digits = toArabicDigits(number);
  return (
    <span className="mx-[0.22em] inline-flex h-[1.3em] w-[1.3em] translate-y-[0.06em] items-center justify-center align-middle">
      <svg
        viewBox="0 0 36 36"
        className="h-full w-full text-teal-600/80 sepia:text-amber-800/80 dark:text-teal-400/80"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r="14.5"
          stroke="currentColor"
          strokeWidth="1.4"
        />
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
  const searchParams = useSearchParams();
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const [data, setData] = useState<MushafPageData | null>(() =>
    getCachedMushafPage(page)
  );
  const [tajweedMap, setTajweedMap] = useState<Record<number, string> | null>(
    null
  );
  const [tajweedStatus, setTajweedStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [jumpInput, setJumpInput] = useState(String(page));

  // Swipe touch state
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const arabicSize = useSyncExternalStore<ArabicFontSize>(
    subscribeStorage,
    getStoredArabicSize,
    () => 20
  );
  const showTajweed = useSyncExternalStore(
    subscribeStorage,
    getStoredShowTajweed,
    () => false
  );
  const swipeDir = useSyncExternalStore<SwipeDirection>(
    subscribeStorage,
    getStoredSwipeDirection,
    () => "rtl"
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

  // Load main Uthmani page data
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

  // Load official Tajweed markup when toggled on
  useEffect(() => {
    if (!showTajweed || !data) return;
    let cancelled = false;
    fetchMushafPageTajweedMap(page)
      .then((map) => {
        if (!cancelled) {
          setTajweedMap(map);
          setTajweedStatus(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTajweedMap(null);
          setTajweedStatus(
            "Data tajwid warna sedang tidak dapat dimuat; menampilkan teks Uthmani polos."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showTajweed, page, data]);

  // Prefetch next page lightly in background
  useEffect(() => {
    if (page < 604) {
      void fetchMushafPage(page + 1).catch(() => {});
    }
  }, [page]);

  // Scroll & sorot ayat tujuan (?s=surat&a=ayat)
  const targetS = searchParams.get("s");
  const targetA = searchParams.get("a");
  const hasData = data !== null;
  useEffect(() => {
    if (!hasData || !targetS || !targetA) return;
    const key = `${targetS}-${targetA}`;
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`ayah-${key}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightKey(key);
      }
    }, 200);
    const clearTimer = window.setTimeout(() => setHighlightKey(null), 3800);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [hasData, targetS, targetA]);

  // Horizontal swipe handler untuk pindah halaman 1–604
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;

    // RTL buku Arab: geser kanan (dx > 0) = halaman berikutnya
    const goNext = swipeDir === "rtl" ? dx > 0 : dx < 0;
    if (goNext && page < 604) {
      router.push(`/halaman/${page + 1}`);
    } else if (!goNext && page > 1) {
      router.push(`/halaman/${page - 1}`);
    }
  };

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
  const lineHeight = getArabicLineHeight(arabicSize);

  return (
    <div
      className="min-h-screen pb-24"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{ touchAction: "pan-y" }}
    >
      {/* Header Tipis & Rapi */}
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/quran"
              aria-label="Kembali ke daftar Qur'an"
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
            <div className="min-w-0">
              <h1 className="text-sm font-bold tracking-tight whitespace-nowrap text-slate-900 sm:text-base sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Halaman {page}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {data && (
              <Link
                href={`/surat/${data.ayahs[0].surahNumber}`}
                title="Mode Surat & Audio"
                className="inline-flex h-8 items-center rounded-full border border-stone-200/90 px-2.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-500/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:text-[#4a3e31] dark:border-white/[0.08] dark:text-slate-300 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
              >
                Audio &amp; Arti
              </Link>
            )}

            <button
              type="button"
              onClick={() => saveLastMushafPage(page)}
              aria-label="Tandai halaman ini"
              title={isBookmarked ? "Halaman ditandai" : "Tandai halaman ini"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                isBookmarked
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "border-stone-200/90 text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:text-[#2b241c] dark:border-white/[0.08] dark:text-slate-300"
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
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Pengaturan Mushaf"
              title="Pengaturan"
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

        {/* Sub-header Tipis: Nama Surat lengkap di kiri, Juz di kanan */}
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 border-t border-stone-200/70 px-4 py-1.5 text-[11px] font-medium text-slate-600 sepia:border-[#d8cbb0] sepia:text-[#6b5a48] dark:border-white/[0.06] dark:text-slate-300">
          <span className="truncate">
            {data ? data.primarySurahName : "Memuat..."}
          </span>
          <span className="shrink-0 text-teal-700 dark:text-teal-400">
            {data ? `Juz ${data.juz}` : ""}
          </span>
        </div>
      </header>

      <main className="animate-bilal-intro mx-auto max-w-3xl px-4 pt-5">
        {showTajweed && tajweedStatus && (
          <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            {tajweedStatus}
          </p>
        )}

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
          <section
            aria-label={`Mushaf Halaman ${page}`}
            className="relative rounded-2xl border-2 border-[#c28e5c]/45 bg-white p-2 shadow-sm sm:p-3 sepia:border-[#a65a3c]/45 sepia:bg-[#fbf5e6] dark:border-[#c9a962]/25 dark:bg-[#181b1e]"
          >
            {/* Bingkai Ornamen Dalam */}
            <div className="relative rounded-xl border border-[#c28e5c]/30 px-4 pt-3 pb-7 sm:px-8 sm:pt-4 sm:pb-8 sepia:border-[#a65a3c]/30 dark:border-teal-500/20">
              {/* Ornamen sudut SVG klasik */}
              <svg
                viewBox="0 0 28 28"
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1 h-5 w-5 text-[#b57c49]/60 sepia:text-[#9c4e32]/65 dark:text-[#c9a962]/45"
                fill="none"
              >
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg
                viewBox="0 0 28 28"
                aria-hidden="true"
                className="pointer-events-none absolute top-1 right-1 h-5 w-5 rotate-90 text-[#b57c49]/60 sepia:text-[#9c4e32]/65 dark:text-[#c9a962]/45"
                fill="none"
              >
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg
                viewBox="0 0 28 28"
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-1 h-5 w-5 -rotate-90 text-[#b57c49]/60 sepia:text-[#9c4e32]/65 dark:text-[#c9a962]/45"
                fill="none"
              >
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg
                viewBox="0 0 28 28"
                aria-hidden="true"
                className="pointer-events-none absolute right-1 bottom-1 h-5 w-5 rotate-180 text-[#b57c49]/60 sepia:text-[#9c4e32]/65 dark:text-[#c9a962]/45"
                fill="none"
              >
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>

              {/* Header tepi atas bingkai: kapsul nama surat | nomor halaman | kapsul Juz */}
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#c28e5c]/25 pb-2.5 text-[11px] sepia:border-[#a65a3c]/25 dark:border-[#c9a962]/20">
                <span className="max-w-[44%] truncate rounded-full border border-[#c28e5c]/35 bg-[#c28e5c]/10 px-2.5 py-0.5 font-semibold text-[#7a4f25] sepia:border-[#a65a3c]/35 sepia:bg-[#a65a3c]/10 sepia:text-[#7c371d] dark:border-[#c9a962]/25 dark:bg-[#c9a962]/10 dark:text-[#dec27e]">
                  {data.primarySurahName}
                </span>
                <span className="font-mono text-xs font-bold text-slate-600 sepia:text-[#5c4331] dark:text-slate-300">
                  {page}
                </span>
                <span className="shrink-0 rounded-full border border-teal-600/30 bg-teal-500/10 px-2.5 py-0.5 font-semibold text-teal-800 sepia:border-[#a65a3c]/35 sepia:bg-[#a65a3c]/10 sepia:text-[#7c371d] dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-300">
                  Juz {data.juz}
                </span>
              </div>

              <div
                lang="ar"
                dir="rtl"
                style={
                  {
                    fontSize: `${arabicSize}px`,
                    lineHeight,
                    "--mushaf-lh": String(lineHeight),
                  } as React.CSSProperties
                }
                className="font-arabic mushaf-lines text-justify text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
              >
                {data.ayahs.map((ayah) => {
                  const rawTajweed =
                    showTajweed && tajweedMap
                      ? tajweedMap[ayah.globalNumber]
                      : null;
                  const segments = rawTajweed
                    ? parseTajweedMarkup(rawTajweed)
                    : null;

                  return (
                    <span key={ayah.globalNumber}>
                      {ayah.isSurahStart && (
                        <div className="my-5 block rounded-xl border border-[#c28e5c]/35 px-4 py-3 text-center sepia:border-[#a65a3c]/35 dark:border-[#c9a962]/25">
                          <p className="text-[1.15em] leading-normal text-teal-700 sepia:text-[#7c371d] dark:text-[#dec27e]">
                            {ayah.surahArabicName}
                          </p>
                          <p className="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {ayah.surahLatinName} &bull; {ayah.revelationType}
                          </p>
                          {ayah.surahNumber !== 1 && ayah.surahNumber !== 9 && (
                            <p className="mt-2 border-t border-stone-200/60 pt-2 text-[1.05em] leading-loose sepia:border-[#a65a3c]/20 dark:border-white/[0.06]">
                              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                            </p>
                          )}
                        </div>
                      )}
                      <span
                        id={`ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                        className={
                          highlightKey ===
                          `${ayah.surahNumber}-${ayah.numberInSurah}`
                            ? "bg-teal-500/20"
                            : undefined
                        }
                      >
                        {segments
                          ? segments.map((seg, i) =>
                              seg.colorClass ? (
                                <span
                                  key={i}
                                  className={`inline ${seg.colorClass}`}
                                >
                                  {seg.text}
                                </span>
                              ) : (
                                <span key={i} className="inline">
                                  {seg.text}
                                </span>
                              )
                            )
                          : ayah.text}
                        <AyatOrnamentMarker number={ayah.numberInSurah} />
                      </span>
                    </span>
                  );
                })}
              </div>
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

        <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
          {swipeDir === "rtl"
            ? "Geser kanan untuk halaman berikutnya • Geser kiri untuk sebelumnya"
            : "Geser kiri untuk halaman berikutnya • Geser kanan untuk sebelumnya"}
        </p>
      </main>

      {/* Modal Pengaturan Cepat */}
      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Mushaf"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="max-h-[88vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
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
              <p className="mb-2 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Ukuran Teks Arab
              </p>
              <ArabicFontSizeControl value={arabicSize} />
            </div>

            {/* Tajwid Warna */}
            <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                  Tajwid Warna
                </span>
                <button
                  type="button"
                  onClick={() => saveShowTajweed(!showTajweed)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    showTajweed
                      ? "bg-teal-600 text-white"
                      : "bg-stone-200 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                  }`}
                >
                  {showTajweed ? "On" : "Off"}
                </button>
              </div>
              {showTajweed && (
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2.5 text-[10px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
                  {TAJWEED_LEGEND.map((item) => (
                    <div key={item.label} className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {item.label}
                      </span>
                    </div>
                  ))}
                  <p className="col-span-2 mt-1 border-t border-stone-200/60 pt-1 text-[10px] text-amber-700 dark:border-white/[0.06] dark:text-amber-300">
                    Sumber markup: quran-tajweed. Tetap rujuk mushaf cetak
                    ter-tashih.
                  </p>
                </div>
              )}
            </div>

            {/* Arah Geser */}
            <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Arah Geser Halaman
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => saveSwipeDirection("rtl")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    swipeDir === "rtl"
                      ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                  }`}
                >
                  RTL (Buku Arab)
                </button>
                <button
                  type="button"
                  onClick={() => saveSwipeDirection("ltr")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    swipeDir === "ltr"
                      ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                  }`}
                >
                  LTR (Buku Latin)
                </button>
              </div>
            </div>

            <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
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
