"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  fetchMushafPage,
  fetchMushafPageTajweedMap,
  getCachedMushafPage,
  type MushafPageData,
} from "@/lib/mushaf";
import {
  fetchMushaf15Page,
  getCachedMushaf15Page,
  type Mushaf15PageData,
} from "@/lib/mushafLines";
import { idbGet, requestPersistentStorage } from "@/lib/offlineDb";
import { getSurahDetail } from "@/lib/quran";
import {
  getStoredArabicSize,
  getStoredLastMushafPage,
  getStoredMushafLayout,
  getStoredShowTajweed,
  getStoredSwipeDirection,
  getStoredTheme,
  saveLastMushafPage,
  saveMushafLayout,
  saveReadingView,
  saveShowTajweed,
  saveSwipeDirection,
  saveTheme,
  subscribeStorage,
  type ArabicFontSize,
  type MushafLayoutMode,
  type ThemeMode,
} from "@/lib/storage";
import { getOfficialSurahName } from "@/lib/surahNames";
import {
  fetchSurahTafsir,
  getCachedSurahTafsir,
  splitTafsirParagraphs,
} from "@/lib/tafsir";
import {
  parseQuranComTajweed,
  parseTajweedMarkup,
  TAJWEED_LEGEND,
} from "@/lib/tajweed";
import ArabicFontSizeControl from "./ArabicFontSizeControl";
import Mushaf15LineRow from "./Mushaf15LineRow";
import { applyThemeClass } from "./ThemeToggle";

interface MushafPageClientProps {
  page: number;
}

interface SelectedAyahRef {
  surahNumber: number;
  surahLatinName: string;
  numberInSurah: number;
  globalKey: string;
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
    <span className="mx-[0.18em] inline-flex h-[1.28em] w-[1.28em] translate-y-[0.06em] items-center justify-center align-middle">
      <svg
        viewBox="0 0 36 36"
        className="h-full w-full text-teal-600/80 sepia:text-[#8c4a2e]/85 dark:text-teal-400/80"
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

export default function MushafPageClient({
  page: initialPage,
}: MushafPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [page, setPage] = useState(initialPage);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  // Data Teks Bebas (alquran.cloud)
  const [data, setData] = useState<MushafPageData | null>(() =>
    getCachedMushafPage(initialPage)
  );
  // Data 15 Baris Asli (quran.com v4)
  const [lineData, setLineData] = useState<Mushaf15PageData | null>(() =>
    getCachedMushaf15Page(initialPage)
  );
  const [lineFallbackNote, setLineFallbackNote] = useState<string | null>(null);

  const [tajweedMap, setTajweedMap] = useState<Record<number, string> | null>(
    null
  );
  const [tajweedStatus, setTajweedStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(!data && !lineData);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [jumpInput, setJumpInput] = useState(String(initialPage));
  const [isPageOfflineSaved, setIsPageOfflineSaved] = useState(false);
  const [showPageDownloadModal, setShowPageDownloadModal] = useState(false);
  const [dlIncludeTafsir, setDlIncludeTafsir] = useState(false);
  const [dlBusy, setDlBusy] = useState(false);
  const [dlNote, setDlNote] = useState<string | null>(null);

  // Popover Ayat (Terjemahan | Tafsir)
  const [selectedAyah, setSelectedAyah] = useState<SelectedAyahRef | null>(
    null
  );
  const [popoverTab, setPopoverTab] = useState<"terjemahan" | "tafsir">(
    "terjemahan"
  );
  const [translationText, setTranslationText] = useState<string | null>(null);
  const [tafsirText, setTafsirText] = useState<string | null>(null);
  const [popoverLoading, setPopoverLoading] = useState(false);

  // Swipe touch state (direct DOM transform via ref tanpa setState tiap pixel)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef<HTMLElement | null>(null);
  const swipeAnimatingRef = useRef(false);

  const goToPage = useCallback((nextPage: number, slideDir?: -1 | 1) => {
    const clamped = Math.max(1, Math.min(604, Math.round(nextPage)));
    if (clamped === page && !slideDir) return;

    const applyPageSwap = () => {
      const nextFree = getCachedMushafPage(clamped);
      const next15 = getCachedMushaf15Page(clamped);
      setPage(clamped);
      setJumpInput(String(clamped));
      setSelectedAyah(null);
      setData(nextFree);
      setLineData(next15);
      setTajweedMap(null);
      setLineFallbackNote(null);
      setError(null);
      setLoading(!nextFree && !next15);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/halaman/${clamped}`);
      }
    };

    const el = frameRef.current;
    if (slideDir && el && !swipeAnimatingRef.current) {
      swipeAnimatingRef.current = true;
      el.style.transition = "transform 160ms ease-out, opacity 160ms ease-out";
      el.style.transform = `translate3d(${slideDir * 36}px, 0, 0)`;
      el.style.opacity = "0.25";
      window.setTimeout(() => {
        applyPageSwap();
        el.style.transition = "none";
        el.style.transform = `translate3d(${-slideDir * 28}px, 0, 0)`;
        el.style.opacity = "0.4";
        void el.offsetWidth;
        el.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out";
        el.style.transform = "translate3d(0, 0, 0)";
        el.style.opacity = "1";
        window.setTimeout(() => {
          swipeAnimatingRef.current = false;
        }, 210);
      }, 160);
    } else {
      applyPageSwap();
      if (el) {
        el.style.transition = "none";
        el.style.transform = "translate3d(0, 0, 0)";
        el.style.opacity = "1";
      }
    }
  }, [page]);

  const mushafLayout = useSyncExternalStore<MushafLayoutMode>(
    subscribeStorage,
    getStoredMushafLayout,
    () => "15lines"
  );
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
  const swipeDir = useSyncExternalStore(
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

  // Sinkronisasi offline shell: jika SW menyajikan shell /halaman/1 saat membuka /halaman/N,
  // baca nomor halaman dari pathname browser aktif.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const match = window.location.pathname.match(/^\/halaman\/(\d+)/);
    const urlPage = match ? Number(match[1]) : initialPage;
    if (
      Number.isInteger(urlPage) &&
      urlPage >= 1 &&
      urlPage <= 604 &&
      urlPage !== initialPage
    ) {
      const t = window.setTimeout(() => goToPage(urlPage), 0);
      return () => window.clearTimeout(t);
    }
  }, [initialPage, goToPage]);

  // Cek status apakah halaman aktif (Teks + 15 Baris) sudah tersimpan di IndexedDB
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      idbGet("mushafPages", page),
      idbGet("mushaf15Pages", page),
    ]).then(([pFree, p15]) => {
      if (!cancelled) setIsPageOfflineSaved(Boolean(pFree && p15));
    });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const handleDownloadCurrentPage = async () => {
    if (dlBusy) return;
    setDlBusy(true);
    setDlNote("Menyimpan halaman ini ke penyimpanan offline...");
    try {
      await requestPersistentStorage();
      const [pFree, p15] = await Promise.all([
        fetchMushafPage(page),
        fetchMushaf15Page(page),
      ]);
      setData(pFree);
      setLineData(p15);
      setLineFallbackNote(null);
      if (dlIncludeTafsir) {
        const sNum = p15.primarySurahNumber ?? pFree.ayahs[0]?.surahNumber ?? 1;
        await fetchSurahTafsir(sNum, "kemenag-id");
      }
      setIsPageOfflineSaved(true);
      setDlNote("Halaman ini tersimpan lengkap (Teks + 15 Baris)!");
      window.setTimeout(() => {
        setShowPageDownloadModal(false);
        setDlNote(null);
      }, 900);
    } catch {
      setDlNote("Gagal menyimpan halaman. Periksa koneksi internet.");
    } finally {
      setDlBusy(false);
    }
  };

  // 1. Muat data halaman Teks Bebas (digunakan untuk fallback, Tajwid, & metadata)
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

  // 2. Muat data 15 Baris Asli (Quran.com v4) jika mode 15lines aktif
  useEffect(() => {
    if (mushafLayout !== "15lines") return;
    if (lineData && lineData.page === page) return;

    let cancelled = false;
    fetchMushaf15Page(page)
      .then((res) => {
        if (!cancelled) {
          setLineData(res);
          setLineFallbackNote(null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLineData(null);
          setLineFallbackNote(
            "Data tata letak 15 baris sedang tidak dapat dimuat; beralih otomatis ke Teks Bebas."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mushafLayout, page, lineData, retryToken]);

  // 3. Muat Tajwid resmi saat mode Teks Bebas + Tajwid aktif
  useEffect(() => {
    if (!showTajweed || !data || mushafLayout === "15lines") return;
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
  }, [showTajweed, page, data, mushafLayout]);

  // 4. Muat terjemahan & tafsir saat ayat diketuk
  useEffect(() => {
    if (!selectedAyah) return;
    let cancelled = false;

    const loadDetails = async () => {
      setPopoverLoading(true);
      try {
        if (popoverTab === "terjemahan") {
          const surah = await getSurahDetail(selectedAyah.surahNumber);
          const found = surah.ayat.find(
            (a) => a.nomorAyat === selectedAyah.numberInSurah
          );
          if (!cancelled) {
            setTranslationText(
              found?.teksIndonesia ?? "Terjemahan belum tersedia."
            );
          }
        } else {
          const cached = getCachedSurahTafsir(selectedAyah.surahNumber);
          const tData =
            cached ?? (await fetchSurahTafsir(selectedAyah.surahNumber));
          const found = tData.tafsir.find(
            (t) => t.ayat === selectedAyah.numberInSurah
          );
          if (!cancelled) {
            setTafsirText(found?.teks ?? "Tafsir belum tersedia.");
          }
        }
      } catch {
        if (!cancelled) {
          if (popoverTab === "terjemahan") {
            setTranslationText("Gagal memuat terjemahan.");
          } else {
            setTafsirText("Gagal memuat tafsir.");
          }
        }
      } finally {
        if (!cancelled) setPopoverLoading(false);
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [selectedAyah, popoverTab]);

  // Prefetch otomatis halaman tetangga (±1 segera, ±2 saat idle)
  useEffect(() => {
    const immediate = [page - 1, page + 1].filter((p) => p >= 1 && p <= 604);
    for (const p of immediate) {
      void fetchMushafPage(p).catch(() => {});
      void fetchMushaf15Page(p).catch(() => {});
    }

    const idleTimer = window.setTimeout(() => {
      const secondary = [page - 2, page + 2].filter((p) => p >= 1 && p <= 604);
      for (const p of secondary) {
        void fetchMushafPage(p).catch(() => {});
        void fetchMushaf15Page(p).catch(() => {});
      }
    }, 600);

    return () => window.clearTimeout(idleTimer);
  }, [page]);

  // Auto-scroll & sorot ayat tujuan (?s=surat&a=ayat)
  const targetS = searchParams.get("s");
  const targetA = searchParams.get("a");
  const ready = data !== null || lineData !== null;
  useEffect(() => {
    if (!ready || !targetS || !targetA) return;
    const key = `${targetS}-${targetA}`;
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`ayah-${key}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightKey(key);
      }
    }, 220);
    const clearTimer = window.setTimeout(() => setHighlightKey(null), 3800);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [ready, targetS, targetA]);

  // Swipe kiri/kanan halaman 1–604 (geser DOM langsung via ref, tanpa setState tiap pixel)
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || swipeAnimatingRef.current) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    if (frameRef.current) {
      frameRef.current.style.transition = "none";
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    const el = frameRef.current;
    if (!start || !t || !el || swipeAnimatingRef.current) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.15) {
      const clamped = Math.max(-70, Math.min(70, dx * 0.45));
      el.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const el = frameRef.current;
    const t = e.changedTouches[0];
    if (!start || !t) {
      if (el) {
        el.style.transition = "transform 180ms ease-out";
        el.style.transform = "translate3d(0, 0, 0)";
      }
      return;
    }

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.25) {
      if (el) {
        el.style.transition = "transform 180ms ease-out";
        el.style.transform = "translate3d(0, 0, 0)";
      }
      return;
    }

    const goNext = swipeDir === "rtl" ? dx > 0 : dx < 0;
    const slideDir: -1 | 1 = dx > 0 ? 1 : -1;
    if (goNext && page < 604) {
      goToPage(page + 1, slideDir);
    } else if (!goNext && page > 1) {
      goToPage(page - 1, slideDir);
    } else if (el) {
      el.style.transition = "transform 180ms ease-out";
      el.style.transform = "translate3d(0, 0, 0)";
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput);
    if (Number.isInteger(num) && num >= 1 && num <= 604) {
      goToPage(num);
    }
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  const handleTapAyah = (ref: SelectedAyahRef) => {
    if (selectedAyah?.globalKey === ref.globalKey) {
      setSelectedAyah(null);
      return;
    }
    setTranslationText(null);
    setTafsirText(null);
    setPopoverTab("terjemahan");
    setSelectedAyah(ref);
  };

  const isBookmarked = bookmarkedPage === page;
  const lineHeight = getArabicLineHeight(arabicSize);

  const activeJuz = lineData?.juz ?? data?.juz ?? 1;
  const activeSurahNum =
    lineData?.primarySurahNumber ?? data?.ayahs[0]?.surahNumber ?? 1;
  const activeSurahName = getOfficialSurahName(
    activeSurahNum,
    lineData?.primarySurahName ?? data?.primarySurahName ?? ""
  );

  const use15LinesRender =
    mushafLayout === "15lines" && lineData !== null && lineData.page === page;

  return (
    <div
      className="min-h-screen overflow-x-clip pb-20"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{ touchAction: "pan-y" }}
    >
      {/* Top Bar Ultra-Ringkas */}
      <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-[500px] items-center justify-between px-2.5 py-2 sm:px-0">
          <Link
            href="/quran"
            aria-label="Kembali ke daftar Qur'an"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-[#f1f0ea] dark:hover:bg-white/10"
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

          <div className="flex items-center gap-1.5">
            {ready && (
              <button
                type="button"
                onClick={() => {
                  saveReadingView("list");
                  router.push(`/surat/${activeSurahNum}`);
                }}
                aria-label="Mode Daftar & Audio Surat"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-stone-200/90 px-2.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-500/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:text-[#4a3e31] dark:border-white/[0.08] dark:text-slate-300 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                  <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                </svg>
                <span>Daftar &amp; Audio</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setDlNote(null);
                setShowPageDownloadModal(true);
              }}
              aria-label={`Unduh halaman ${page} untuk offline`}
              title={
                isPageOfflineSaved
                  ? "Halaman tersimpan offline (Teks + 15 Baris)"
                  : "Simpan halaman ini untuk offline"
              }
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                isPageOfflineSaved
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "border-stone-200/90 text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:text-[#2b241c] dark:border-white/[0.08] dark:text-slate-300"
              }`}
            >
              {isPageOfflineSaved ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12m0 0-4-4m4 4 4-4" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
              )}
            </button>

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
      </header>

      {/* Container Portrait proporsional menyerupai buku Mushaf (max-w-[490px] di tablet/desktop) */}
      <main className="animate-bilal-intro mx-auto max-w-[490px] px-2 pt-2.5 sm:px-0 sm:pt-4">
        {mushafLayout === "free" && showTajweed && tajweedStatus && (
          <p className="mb-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            {tajweedStatus}
          </p>
        )}

        {loading && !ready ? (
          <div className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-6 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="h-8 w-full animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
            <div className="h-8 w-5/6 animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
            <div className="h-8 w-full animate-pulse rounded-lg bg-stone-200/70 dark:bg-white/5" />
          </div>
        ) : error && !ready ? (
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
                setLineData(null);
                setRetryToken((t) => t + 1);
              }}
              className="mt-3 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Coba Lagi
            </button>
          </div>
        ) : (
          <section
            ref={frameRef}
            aria-label={`Mushaf Halaman ${page}`}
            style={{ willChange: "transform, opacity" }}
            className="relative rounded-2xl border-2 border-[#b57c49]/50 bg-white p-1.5 shadow-sm sm:p-2 sepia:border-[#9e4f32]/50 sepia:bg-[#fbf5e6] dark:border-[#c9a962]/25 dark:bg-[#181b1e]"
          >
            {/* Bingkai Ornamen Dalam */}
            <div className="relative rounded-xl border border-[#b57c49]/35 px-2.5 pt-2 pb-5 sm:px-5 sm:pt-3 sm:pb-7 sepia:border-[#9e4f32]/30 dark:border-teal-500/20">
              {/* Ornamen sudut SVG klasik */}
              <svg viewBox="0 0 28 28" aria-hidden="true" className="pointer-events-none absolute top-1 left-1 h-4 w-4 text-[#b57c49]/65 sepia:text-[#9c4e32]/70 dark:text-[#c9a962]/45" fill="none">
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg viewBox="0 0 28 28" aria-hidden="true" className="pointer-events-none absolute top-1 right-1 h-4 w-4 rotate-90 text-[#b57c49]/65 sepia:text-[#9c4e32]/70 dark:text-[#c9a962]/45" fill="none">
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg viewBox="0 0 28 28" aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 h-4 w-4 -rotate-90 text-[#b57c49]/65 sepia:text-[#9c4e32]/70 dark:text-[#c9a962]/45" fill="none">
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <svg viewBox="0 0 28 28" aria-hidden="true" className="pointer-events-none absolute right-1 bottom-1 h-4 w-4 rotate-180 text-[#b57c49]/65 sepia:text-[#9c4e32]/70 dark:text-[#c9a962]/45" fill="none">
                <path d="M2 16V4a2 2 0 0 1 2-2h12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
              </svg>

              {/* Header bingkai tunggal (nomor halaman hanya tampil 1x di tengah) */}
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#b57c49]/25 pb-2 text-[11px] sepia:border-[#9e4f32]/25 dark:border-[#c9a962]/20">
                <span className="shrink-0 rounded-full border border-teal-600/30 bg-teal-500/10 px-2.5 py-0.5 font-semibold text-teal-800 sepia:border-[#9e4f32]/35 sepia:bg-[#9e4f32]/10 sepia:text-[#7c371d] dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-300">
                  Juz {activeJuz}
                </span>

                <span className="font-mono text-xs font-bold text-slate-600 sepia:text-[#5c4331] dark:text-slate-300">
                  {page}
                </span>

                <span className="max-w-[54%] truncate rounded-full border border-[#b57c49]/35 bg-[#b57c49]/10 px-2.5 py-0.5 font-semibold text-[#7a4f25] sepia:border-[#9e4f32]/35 sepia:bg-[#9e4f32]/10 sepia:text-[#7c371d] dark:border-[#c9a962]/25 dark:bg-[#c9a962]/10 dark:text-[#dec27e]">
                  {activeSurahNum}. {activeSurahName}
                </span>
              </div>

              {/* MODE 1: Tata Letak 15 Baris Asli (Madinah / Quran.com v4 + shrink-to-fit per baris) */}
              {use15LinesRender && lineData ? (
                <div
                  lang="ar"
                  dir="rtl"
                  className="font-arabic flex flex-col gap-1 text-[clamp(0.95rem,4.1vw,1.32rem)] leading-[1.85] text-slate-900 sm:gap-1.5 sm:leading-[1.95] sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                >
                  {lineData.lines.map((line) => (
                    <div key={line.lineNumber}>
                      {line.startsSurah && (
                        <div className="my-1.5 rounded-lg border border-[#b57c49]/35 px-2.5 py-1 text-center sepia:border-[#9e4f32]/35 dark:border-[#c9a962]/25">
                          <p className="font-sans text-[10.5px] font-semibold text-[#7a4f25] sepia:text-[#7c371d] dark:text-[#dec27e]">
                            {line.startsSurah.surahName} &bull; Surat{" "}
                            {line.startsSurah.surahNumber}
                          </p>
                          {line.startsSurah.showBismillah && (
                            <p className="mt-0.5 text-[1.04em] leading-normal">
                              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                            </p>
                          )}
                        </div>
                      )}

                      <Mushaf15LineRow>
                        {line.words.map((w) => {
                          const key = `${w.surahNumber}-${w.ayahNumber}`;
                          const isEnd = w.charType === "end";
                          const isHighlighted =
                            highlightKey === key ||
                            selectedAyah?.globalKey === w.verseKey;

                          return (
                            <span
                              key={w.id}
                              id={isEnd ? `ayah-${key}` : undefined}
                              onClick={() =>
                                handleTapAyah({
                                  surahNumber: w.surahNumber,
                                  surahLatinName: getOfficialSurahName(
                                    w.surahNumber,
                                    `Surah ${w.surahNumber}`
                                  ),
                                  numberInSurah: w.ayahNumber,
                                  globalKey: w.verseKey,
                                })
                              }
                              className={`shrink-0 cursor-pointer whitespace-nowrap ${
                                isHighlighted ? "bg-teal-500/20" : ""
                              }`}
                            >
                              {isEnd ? (
                                <AyatOrnamentMarker number={w.ayahNumber} />
                              ) : showTajweed && w.tajweedText ? (
                                parseQuranComTajweed(w.tajweedText).map(
                                  (seg, i) =>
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
                              ) : (
                                w.text
                              )}
                            </span>
                          );
                        })}
                      </Mushaf15LineRow>
                    </div>
                  ))}
                </div>
              ) : data ? (
                /* MODE 2: Teks Bebas (ukuran numerik 12–40 & Tajwid Warna) */
                <div
                  lang="ar"
                  dir="rtl"
                  style={
                    {
                      fontSize: `${arabicSize}px`,
                      lineHeight,
                      textAlign: "justify",
                      "--mushaf-lh": String(lineHeight),
                    } as React.CSSProperties
                  }
                  className="font-arabic mushaf-lines text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                >
                  {data.ayahs.map((ayah) => {
                    const rawTajweed =
                      showTajweed && tajweedMap
                        ? tajweedMap[ayah.globalNumber]
                        : null;
                    const segments = rawTajweed
                      ? parseTajweedMarkup(rawTajweed)
                      : null;
                    const vKey = `${ayah.surahNumber}:${ayah.numberInSurah}`;
                    const isSelected = selectedAyah?.globalKey === vKey;

                    return (
                      <span key={ayah.globalNumber}>
                        {ayah.isSurahStart && (
                          <div className="my-3.5 block rounded-xl border border-[#b57c49]/35 px-3 py-2 text-center sepia:border-[#9e4f32]/35 dark:border-[#c9a962]/25">
                            <p className="text-[1.15em] leading-normal text-teal-700 sepia:text-[#7c371d] dark:text-[#dec27e]">
                              {ayah.surahArabicName}
                            </p>
                            <p className="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {ayah.surahLatinName} &bull; {ayah.revelationType}{" "}
                              &bull; {ayah.surahNumber}
                            </p>
                            {ayah.surahNumber !== 1 &&
                              ayah.surahNumber !== 9 && (
                                <p className="mt-1.5 border-t border-stone-200/60 pt-1.5 text-[1.05em] leading-loose sepia:border-[#9e4f32]/20 dark:border-white/[0.06]">
                                  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                                </p>
                              )}
                          </div>
                        )}
                        <span
                          id={`ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                          onClick={() =>
                            handleTapAyah({
                              surahNumber: ayah.surahNumber,
                              surahLatinName: ayah.surahLatinName,
                              numberInSurah: ayah.numberInSurah,
                              globalKey: vKey,
                            })
                          }
                          className={`cursor-pointer ${
                            isSelected ||
                            highlightKey ===
                              `${ayah.surahNumber}-${ayah.numberInSurah}`
                              ? "bg-teal-500/20"
                              : ""
                          }`}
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
              ) : null}
            </div>
          </section>
        )}

        {/* Bar Navigasi Kompak */}
        <nav
          aria-label="Navigasi halaman Mushaf"
          className="mt-4 flex items-center justify-between gap-2"
        >
          {page > 1 ? (
            <button
              type="button"
              onClick={() => goToPage(page - 1, -1)}
              className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              &larr; Hal. {page - 1}
            </button>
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
            <button
              type="button"
              onClick={() => goToPage(page + 1, 1)}
              className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              Hal. {page + 1} &rarr;
            </button>
          ) : (
            <div />
          )}
        </nav>
      </main>

      {/* Popover Ayat saat diketuk */}
      {selectedAyah && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Ayat ${selectedAyah.numberInSurah}`}
          onClick={() => setSelectedAyah(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-xs sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.08]">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                {selectedAyah.surahLatinName} &bull; Ayat{" "}
                {selectedAyah.numberInSurah}
              </span>
              <button
                type="button"
                onClick={() => setSelectedAyah(null)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-2 border-b border-stone-200/70 text-xs font-semibold sepia:border-[#d8cbb0] dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => setPopoverTab("terjemahan")}
                className={`border-b-2 py-2 transition ${
                  popoverTab === "terjemahan"
                    ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                    : "border-transparent text-slate-500"
                }`}
              >
                Terjemahan
              </button>
              <button
                type="button"
                onClick={() => setPopoverTab("tafsir")}
                className={`border-b-2 py-2 transition ${
                  popoverTab === "tafsir"
                    ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                    : "border-transparent text-slate-500"
                }`}
              >
                Tafsir
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 text-sm leading-relaxed text-slate-700 sepia:text-[#3b2f24] dark:text-slate-300">
              {popoverLoading ? (
                <div className="space-y-2">
                  <div className="h-4 w-full animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
                  <div className="h-4 w-4/5 animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
                </div>
              ) : popoverTab === "terjemahan" ? (
                <p>{translationText ?? "Memuat terjemahan..."}</p>
              ) : (
                <div className="space-y-2.5">
                  {tafsirText ? (
                    splitTafsirParagraphs(tafsirText).map((p, i) => (
                      <p key={i}>{p}</p>
                    ))
                  ) : (
                    <p>Memuat tafsir...</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-200/70 px-4 py-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.06]">
              <Link
                href={`/tafsir?surat=${selectedAyah.surahNumber}&ayat=${selectedAyah.numberInSurah}`}
                onClick={() => setSelectedAyah(null)}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-white/[0.08] dark:text-slate-200"
              >
                Halaman Tafsir
              </Link>
              <Link
                href={`/surat/${selectedAyah.surahNumber}?ayat=${selectedAyah.numberInSurah}`}
                onClick={() => setSelectedAyah(null)}
                className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
              >
                Mode Surat &amp; Audio
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Modal Unduh Tafsir / Audio untuk Surat di Halaman Ini */}
      {showPageDownloadModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Unduh Offline ${activeSurahName}`}
          onClick={() => {
            if (!dlBusy) setShowPageDownloadModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <h3 className="text-sm font-bold">
              Unduh Offline &mdash; {activeSurahName}
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Teks Al-Qur&apos;an (15 Baris) sudah otomatis siap offline. Anda
              dapat menyimpan Tafsir surat ini atau membuka Mode Daftar untuk
              mengunduh Audio Murottal.
            </p>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2 text-xs sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315]">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={dlIncludeTafsir}
                  disabled={dlBusy}
                  onChange={(e) => setDlIncludeTafsir(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
                <span>Tafsir Kemenag ({activeSurahName})</span>
              </span>
              <span className="text-[11px] text-slate-500">±35 KB</span>
            </label>
            {dlNote && (
              <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                {dlNote}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={dlBusy}
                onClick={() => setShowPageDownloadModal(false)}
                className="rounded-lg border border-stone-200 px-3.5 py-1.5 text-xs font-semibold dark:border-white/[0.08]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={dlBusy || !dlIncludeTafsir}
                onClick={handleDownloadCurrentPage}
                className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {dlBusy ? "Menyimpan..." : "Unduh Tafsir"}
              </button>
            </div>
          </div>
        </div>
      )}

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

            <div className="mb-1">
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Mode Baca
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => saveReadingView("mushaf")}
                  className="rounded-xl border border-teal-500 bg-teal-500/10 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300"
                >
                  Mushaf 15 Baris
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveReadingView("list");
                    setShowSettings(false);
                    router.push(`/surat/${activeSurahNum}`);
                  }}
                  className="rounded-xl border border-stone-200 py-2 text-xs font-semibold text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                >
                  Baris Vertikal
                </button>
              </div>
            </div>

            {/* Tata Letak: 15 Baris Asli vs Teks Bebas */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Tata Letak Halaman
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => saveMushafLayout("15lines")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    mushafLayout === "15lines"
                      ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                  }`}
                >
                  15 Baris Asli
                </button>
                <button
                  type="button"
                  onClick={() => saveMushafLayout("free")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    mushafLayout === "free"
                      ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                  }`}
                >
                  Teks Bebas
                </button>
              </div>
              {mushafLayout === "15lines" && lineFallbackNote && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  <span>Data 15 baris halaman ini belum tersimpan offline.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(false);
                      setShowPageDownloadModal(true);
                    }}
                    className="shrink-0 rounded-lg bg-teal-600 px-2.5 py-1 text-[10.5px] font-semibold text-white"
                  >
                    Unduh
                  </button>
                </div>
              )}
            </div>

            {/* Saklar Tajwid Warna (selalu tampil di mode 15 Baris maupun Teks Bebas) */}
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
                </div>
              )}
            </div>

            {/* Ukuran Arab (khusus Teks Bebas) */}
            {mushafLayout === "free" && (
              <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
                <p className="mb-2 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                  Ukuran Teks Arab
                </p>
                <ArabicFontSizeControl value={arabicSize} />
              </div>
            )}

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
