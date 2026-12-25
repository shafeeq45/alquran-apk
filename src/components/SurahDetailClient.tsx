"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ALARM_TRIGGER_EVENT } from "@/lib/alarm";
import { getJuzForSurahAndAyat } from "@/lib/juz";
import {
  deleteOfflineAudio,
  downloadAndSaveOfflineAudio,
  estimateAudioSizeBytes,
  findOfflineAlternativesForSurah,
  getOfflineAudio,
  type OfflineAudioMeta,
} from "@/lib/offlineAudio";
import { fetchSurahTajweedMap } from "@/lib/mushaf";
import {
  getFullSurahAudioUrl,
  getQariMeta,
  getSurahDetail,
  QARI_LIST,
  resolveAyatAudio,
  sanitizeArabicText,
  type QariKey,
  type SurahDetail,
} from "@/lib/quran";
import { parseTajweedMarkup, TAJWEED_LEGEND } from "@/lib/tajweed";
import {
  BOOKMARK_COLOR_STYLES,
  clearBookmarkForLabel,
  createCustomBookmarkLabel,
  deleteCustomBookmarkLabel,
  getRawBookmarkLabels,
  getRawLastRead,
  getStoredArabicSize,
  getStoredPreferredAyatQari,
  getStoredQari,
  getStoredReadingView,
  getStoredShowLatin,
  getStoredShowTajweed,
  getStoredShowTranslation,
  getStoredTheme,
  parseBookmarkLabels,
  saveQari,
  saveReadingView,
  saveShowLatin,
  saveShowTajweed,
  saveShowTranslation,
  saveTheme,
  setBookmarkForLabel,
  subscribeStorage,
  type ArabicFontSize,
  type BookmarkColor,
  type ReadingViewMode,
  type ThemeMode,
} from "@/lib/storage";
import ArabicFontSizeControl from "./ArabicFontSizeControl";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";
import TafsirInlineSheet from "./TafsirInlineSheet";
import { applyThemeClass } from "./ThemeToggle";

interface SurahDetailClientProps {
  surah: SurahDetail;
}

function getArabicLineHeight(px: number): number {
  if (px <= 16) return 2.25;
  if (px <= 22) return 2.35;
  if (px <= 30) return 2.4;
  return 2.45;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(
      2,
      "0"
    )}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const QARI_PICKER_GROUPS: CustomPickerGroup[] = [
  {
    label: "Per Surat & Per Ayat",
    accent: "emerald",
    options: QARI_LIST.filter((q) => q.hasPerAyat).map((q) => ({
      id: q.id,
      label: q.name,
    })),
  },
  {
    label: "Surat Penuh Saja",
    accent: "amber",
    options: QARI_LIST.filter((q) => !q.hasPerAyat).map((q) => ({
      id: q.id,
      label: q.name,
      badge: "Full",
    })),
  },
];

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

export default function SurahDetailClient({
  surah: initialSurah,
}: SurahDetailClientProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [surah, setSurah] = useState<SurahDetail>(initialSurah);

  // Sinkronisasi offline shell: jika SW menyajikan shell /surat/1 saat membuka /surat/5,
  // baca nomor surat dari URL browser aktif lalu muat surat sebenarnya dari IndexedDB.
  useEffect(() => {
    const match = pathname?.match(/^\/surat\/(\d+)/);
    const urlNomor = match ? Number(match[1]) : initialSurah.nomor;
    if (
      !Number.isInteger(urlNomor) ||
      urlNomor < 1 ||
      urlNomor > 114 ||
      urlNomor === surah.nomor
    ) {
      return;
    }
    let cancelled = false;
    getSurahDetail(urlNomor)
      .then((loaded) => {
        if (!cancelled) setSurah(loaded);
      })
      .catch(() => {
        // Biarkan tetap tampil jika surat target belum ada di cache & sedang offline
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, initialSurah.nomor, surah.nomor]);
  const [highlightedAyat, setHighlightedAyat] = useState<number | null>(null);
  const [selectedMushafAyat, setSelectedMushafAyat] = useState<number | null>(
    null
  );
  const [openBookmarkAyat, setOpenBookmarkAyat] = useState<number | null>(null);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showJumpModal, setShowJumpModal] = useState(false);
  const [playerMinimized, setPlayerMinimized] = useState(false);
  const [copiedAyatNum, setCopiedAyatNum] = useState<number | null>(null);
  const [tafsirAyat, setTafsirAyat] = useState<{
    nomorAyat: number;
    teksArab: string;
  } | null>(null);

  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<BookmarkColor>("rose");
  const [downloadingAudio, setDownloadingAudio] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [offlineAlt, setOfflineAlt] = useState<OfflineAudioMeta | null>(null);
  const [confirmAudioDownload, setConfirmAudioDownload] = useState<{
    bytes: number;
    exact: boolean;
  } | null>(null);
  const [isSavedOffline, setIsSavedOffline] = useState(false);
  const [playingOffline, setPlayingOffline] = useState(false);
  const offlineBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
        offlineBlobUrlRef.current = null;
      }
    };
  }, []);

  const showLatin = useSyncExternalStore(
    subscribeStorage,
    getStoredShowLatin,
    () => true
  );
  const showTranslation = useSyncExternalStore(
    subscribeStorage,
    getStoredShowTranslation,
    () => true
  );
  const showTajweed = useSyncExternalStore(
    subscribeStorage,
    getStoredShowTajweed,
    () => false
  );
  const [tajweedMap, setTajweedMap] = useState<Record<number, string> | null>(
    null
  );

  useEffect(() => {
    if (!showTajweed) return;
    let cancelled = false;
    fetchSurahTajweedMap(surah.nomor)
      .then((map) => {
        if (!cancelled) setTajweedMap(map);
      })
      .catch(() => {
        if (!cancelled) setTajweedMap(null);
      });
    return () => {
      cancelled = true;
    };
  }, [showTajweed, surah.nomor]);
  const readingView = useSyncExternalStore<ReadingViewMode>(
    subscribeStorage,
    getStoredReadingView,
    () => "mushaf"
  );
  const arabicSize = useSyncExternalStore<ArabicFontSize>(
    subscribeStorage,
    getStoredArabicSize,
    () => 20
  );
  const currentTheme = useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    getStoredTheme,
    () => "dark"
  );
  const qari = useSyncExternalStore<QariKey>(
    subscribeStorage,
    getStoredQari,
    () => "05"
  );

  useEffect(() => {
    let cancelled = false;
    getOfflineAudio(qari, surah.nomor).then((rec) => {
      if (!cancelled) setIsSavedOffline(Boolean(rec));
    });
    return () => {
      cancelled = true;
    };
  }, [qari, surah.nomor]);
  const preferredAyatQari = useSyncExternalStore<QariKey>(
    subscribeStorage,
    getStoredPreferredAyatQari,
    () => "05"
  );
  const [activeAyatQariName, setActiveAyatQariName] = useState<string | null>(
    null
  );
  const [audioFallbackToast, setAudioFallbackToast] = useState<string | null>(
    null
  );
  const shownFallbackNoticeRef = useRef(false);
  const rawLabels = useSyncExternalStore(
    subscribeStorage,
    getRawBookmarkLabels,
    () => null
  );
  const rawLegacyLastRead = useSyncExternalStore(
    subscribeStorage,
    getRawLastRead,
    () => null
  );

  const bookmarkLabels = useMemo(
    () => parseBookmarkLabels(rawLabels, rawLegacyLastRead),
    [rawLabels, rawLegacyLastRead]
  );

  // Per-ayat audio state
  const ayatAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAyat, setPlayingAyat] = useState<number | null>(null);

  // Full surah audio state
  const fullAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isFullPlaying, setIsFullPlaying] = useState(false);
  const [fullCurrentTime, setFullCurrentTime] = useState(0);
  const [fullDuration, setFullDuration] = useState(0);

  const activeAyatForJuz = highlightedAyat ?? selectedMushafAyat ?? 1;
  const currentJuz = useMemo(
    () => getJuzForSurahAndAyat(surah.nomor, activeAyatForJuz),
    [surah.nomor, activeAyatForJuz]
  );

  // Scroll & highlight otomatis jika ada query ?ayat=N
  useEffect(() => {
    const ayatParam = Number(searchParams.get("ayat"));
    if (
      !Number.isInteger(ayatParam) ||
      ayatParam < 1 ||
      ayatParam > surah.jumlahAyat
    ) {
      return;
    }

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`ayat-${ayatParam}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedAyat(ayatParam);
      }
    }, 150);

    const clearTimer = window.setTimeout(() => {
      setHighlightedAyat(null);
    }, 3500);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [searchParams, surah.jumlahAyat]);

  // Cleanup audio on unmount
  useEffect(() => {
    const ayatEl = ayatAudioRef.current;
    const fullEl = fullAudioRef.current;
    return () => {
      ayatEl?.pause();
      fullEl?.pause();
    };
  }, []);

  const stopFullAudio = useCallback(() => {
    const fullEl = fullAudioRef.current;
    if (fullEl && !fullEl.paused) {
      fullEl.pause();
    }
    setIsFullPlaying(false);
  }, []);

  const stopAyatAudio = useCallback(() => {
    const ayatEl = ayatAudioRef.current;
    if (ayatEl && !ayatEl.paused) {
      ayatEl.pause();
    }
    setPlayingAyat(null);
    setActiveAyatQariName(null);
  }, []);

  // Jeda murattal otomatis jika alarm sholat/adzan berbunyi
  useEffect(() => {
    const handleAlarmTrigger = () => {
      stopFullAudio();
      stopAyatAudio();
    };
    window.addEventListener(ALARM_TRIGGER_EVENT, handleAlarmTrigger);
    return () => {
      window.removeEventListener(ALARM_TRIGGER_EVENT, handleAlarmTrigger);
    };
  }, [stopFullAudio, stopAyatAudio]);

  // Integrasi Media Session API untuk kontrol di layar kunci / notifikasi HP
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }

    const qariName =
      QARI_LIST.find((item) => item.id === qari)?.name ?? "Qari";

    if (isFullPlaying) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `QS. ${surah.namaLatin} (${surah.arti})`,
        artist: qariName,
        album: "BilalQur'an",
        artwork: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        ],
      });
      navigator.mediaSession.playbackState = "playing";
    } else if (playingAyat !== null) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `QS. ${surah.namaLatin} • Ayat ${playingAyat}`,
        artist: qariName,
        album: "BilalQur'an",
        artwork: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        ],
      });
      navigator.mediaSession.playbackState = "playing";
    } else {
      navigator.mediaSession.playbackState = "paused";
    }

    navigator.mediaSession.setActionHandler("play", () => {
      const fullEl = fullAudioRef.current;
      if (fullEl && fullEl.src) {
        fullEl
          .play()
          .then(() => setIsFullPlaying(true))
          .catch(() => setIsFullPlaying(false));
      }
    });

    navigator.mediaSession.setActionHandler("pause", () => {
      stopFullAudio();
      stopAyatAudio();
    });

    navigator.mediaSession.setActionHandler("seekto", (details) => {
      const fullEl = fullAudioRef.current;
      if (fullEl && typeof details.seekTime === "number") {
        fullEl.currentTime = details.seekTime;
        setFullCurrentTime(details.seekTime);
      }
    });

    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
      navigator.mediaSession.setActionHandler("seekto", null);
    };
  }, [
    isFullPlaying,
    playingAyat,
    qari,
    surah.namaLatin,
    surah.arti,
    stopFullAudio,
    stopAyatAudio,
  ]);

  const handleToggleLabelBookmark = (labelId: string, ayatNumber: number) => {
    const target = bookmarkLabels.find((l) => l.id === labelId);
    const isAlreadyHere =
      target?.position?.nomor === surah.nomor &&
      target?.position?.ayat === ayatNumber;

    if (isAlreadyHere) {
      clearBookmarkForLabel(labelId);
    } else {
      setBookmarkForLabel(labelId, {
        nomor: surah.nomor,
        namaLatin: surah.namaLatin,
        namaArab: surah.nama,
        ayat: ayatNumber,
      });
    }
  };

  const handleCreateCustomLabel = (ayatNumber: number) => {
    const created = createCustomBookmarkLabel(newLabelName, newLabelColor);
    if (!created) return;
    setBookmarkForLabel(created.id, {
      nomor: surah.nomor,
      namaLatin: surah.namaLatin,
      namaArab: surah.nama,
      ayat: ayatNumber,
    });
    setNewLabelName("");
  };

  const handleDownloadSurahAudio = async () => {
    if (downloadingAudio) return;

    if (isSavedOffline) {
      await deleteOfflineAudio(qari, surah.nomor);
      setIsSavedOffline(false);
      setPlayingOffline(false);
      setDownloadNote("Audio offline surat ini dihapus.");
      window.setTimeout(() => setDownloadNote(null), 2800);
      return;
    }

    const est = await estimateAudioSizeBytes(qari, surah.nomor, surah.jumlahAyat);
    setConfirmAudioDownload(est);
  };

  const handleConfirmAudioDownload = async () => {
    setConfirmAudioDownload(null);
    if (downloadingAudio) return;

    setDownloadingAudio(true);
    setDownloadNote("Menyimpan audio ke dalam aplikasi...");
    try {
      await downloadAndSaveOfflineAudio(qari, surah.nomor, (loaded, total) => {
        if (total > 0) {
          const pct = Math.round((loaded / total) * 100);
          setDownloadNote(`Mengunduh offline... ${pct}%`);
        }
      });
      setIsSavedOffline(true);
      setOfflineAlt(null);
      setDownloadNote("Tersimpan Offline — siap diputar tanpa internet!");
      window.setTimeout(() => setDownloadNote(null), 3500);
    } catch (err) {
      setDownloadNote(
        err instanceof Error ? err.message : "Gagal menyimpan audio offline."
      );
    } finally {
      setDownloadingAudio(false);
    }
  };

  const handleToggleAyatAudio = (
    ayatNumber: number,
    audioMap: Record<string, string>
  ) => {
    const ayatEl = ayatAudioRef.current;
    if (!ayatEl) return;

    if (playingAyat === ayatNumber) {
      stopAyatAudio();
      return;
    }

    const resolved = resolveAyatAudio(
      qari,
      surah.nomor,
      ayatNumber,
      audioMap,
      preferredAyatQari
    );
    if (!resolved.url) return;

    stopFullAudio();
    ayatEl.src = resolved.url;
    setPlayingAyat(ayatNumber);
    setActiveAyatQariName(resolved.actualQariName);

    if (resolved.usedFallback && !shownFallbackNoticeRef.current) {
      shownFallbackNoticeRef.current = true;
      setAudioFallbackToast(
        `${resolved.requestedQariName} hanya tersedia surat penuh — memutar ayat dengan ${resolved.actualQariName}.`
      );
      window.setTimeout(() => setAudioFallbackToast(null), 4500);
    }

    ayatEl.play().catch(() => {
      setPlayingAyat(null);
      setActiveAyatQariName(null);
    });
  };

  const handleToggleFullAudio = async () => {
    const fullEl = fullAudioRef.current;
    if (!fullEl) return;

    if (isFullPlaying) {
      stopFullAudio();
      return;
    }

    stopAyatAudio();

    // Prioritas Offline-First: cek IndexedDB sebelum streaming online
    const offlineRecord = await getOfflineAudio(qari, surah.nomor);
    if (offlineRecord) {
      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(offlineRecord.blob);
      offlineBlobUrlRef.current = blobUrl;
      fullEl.src = blobUrl;
      setPlayingOffline(true);
      fullEl
        .play()
        .then(() => setIsFullPlaying(true))
        .catch(() => setIsFullPlaying(false));
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const alts = await findOfflineAlternativesForSurah(surah.nomor, qari);
      if (alts.length > 0) {
        setOfflineAlt(alts[0]);
        setDownloadNote(
          `Sedang offline. Tersedia offline untuk qori': ${alts[0].qoriName}.`
        );
      } else {
        setOfflineAlt(null);
        setDownloadNote("Sedang offline dan audio surat ini belum disimpan.");
        window.setTimeout(() => setDownloadNote(null), 4500);
      }
      return;
    }

    setPlayingOffline(false);
    if (offlineBlobUrlRef.current) {
      URL.revokeObjectURL(offlineBlobUrlRef.current);
      offlineBlobUrlRef.current = null;
    }

    const url = getFullSurahAudioUrl(qari, surah.nomor, surah.audioFull);
    if (!url) return;

    if (fullEl.src !== url) {
      fullEl.src = url;
    }

    fullEl
      .play()
      .then(() => setIsFullPlaying(true))
      .catch(() => setIsFullPlaying(false));
  };

  const handleQariChange = async (nextQari: QariKey) => {
    saveQari(nextQari);

    if (playingAyat !== null) {
      stopAyatAudio();
    }

    const fullEl = fullAudioRef.current;
    if (fullEl) {
      const wasPlaying = isFullPlaying;
      fullEl.pause();
      setFullCurrentTime(0);
      setFullDuration(0);

      const offlineRecord = await getOfflineAudio(nextQari, surah.nomor);
      if (offlineRecord) {
        if (offlineBlobUrlRef.current) {
          URL.revokeObjectURL(offlineBlobUrlRef.current);
        }
        const blobUrl = URL.createObjectURL(offlineRecord.blob);
        offlineBlobUrlRef.current = blobUrl;
        fullEl.src = blobUrl;
        setPlayingOffline(true);
        if (wasPlaying) {
          fullEl
            .play()
            .then(() => setIsFullPlaying(true))
            .catch(() => setIsFullPlaying(false));
        }
        return;
      }

      setPlayingOffline(false);
      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
        offlineBlobUrlRef.current = null;
      }
      const nextUrl = getFullSurahAudioUrl(
        nextQari,
        surah.nomor,
        surah.audioFull
      );
      if (nextUrl) {
        fullEl.src = nextUrl;
        if (wasPlaying) {
          fullEl
            .play()
            .then(() => setIsFullPlaying(true))
            .catch(() => setIsFullPlaying(false));
        }
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fullEl = fullAudioRef.current;
    if (!fullEl) return;
    const nextTime = Number(e.target.value);
    fullEl.currentTime = nextTime;
    setFullCurrentTime(nextTime);
  };

  const handleJumpToAyat = (ayatNum: number) => {
    setShowJumpModal(false);
    const el = document.getElementById(`ayat-${ayatNum}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedAyat(ayatNum);
      window.setTimeout(() => setHighlightedAyat(null), 3000);
    }
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  const showBismillah = surah.nomor !== 1 && surah.nomor !== 9;
  const selectedMushafObj =
    selectedMushafAyat !== null
      ? surah.ayat.find((a) => a.nomorAyat === selectedMushafAyat) ?? null
      : null;

  const activeQariMeta = getQariMeta(qari);

  return (
    <div className={`min-h-screen ${playerMinimized ? "pb-24" : "pb-44"}`}>
      {/* Hidden shared audio element for per-ayat streaming */}
      <audio
        ref={ayatAudioRef}
        preload="none"
        onEnded={() => setPlayingAyat(null)}
        onError={() => setPlayingAyat(null)}
      />

      {/* Hidden audio element for full-surah murattal streaming */}
      <audio
        ref={fullAudioRef}
        preload="none"
        onTimeUpdate={(e) => setFullCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setFullDuration(e.currentTarget.duration)}
        onEnded={() => {
          setIsFullPlaying(false);
          setFullCurrentTime(0);
        }}
        onError={() => setIsFullPlaying(false)}
      />

      {/* Top Bar Tipis */}
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/quran"
              aria-label="Kembali ke daftar surat"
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
              Surah {surah.nomor}: {surah.namaLatin}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setShowJumpModal(true)}
              aria-label="Lompat ke ayat"
              title="Lompat ke ayat"
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-slate-600 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-slate-300 dark:hover:bg-white/10"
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
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
              <span className="hidden sm:inline">Ayat</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              aria-label="Pengaturan tampilan baca"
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

        {/* Sub-header info tipis: nama surat di kiri, Juz di kanan */}
        <div className="mx-auto flex max-w-3xl items-center justify-between border-t border-stone-200/70 px-4 py-1.5 text-[11px] font-medium text-slate-500 sepia:border-[#d8cbb0] sepia:text-[#6b5a48] dark:border-white/[0.06] dark:text-slate-400">
          <span>
            {surah.namaLatin} &bull; {surah.arti}
          </span>
          <span className="text-teal-700 dark:text-teal-400">
            Juz {currentJuz}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {/* Bingkai / Banner Nama Surat Klasik Elegan */}
        <section
          aria-label="Header Surat"
          className="mb-6 rounded-2xl border border-stone-200/90 bg-white px-4 py-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
        >
          <div className="grid grid-cols-3 items-center gap-2 border border-teal-700/20 px-3 py-3 rounded-xl dark:border-teal-400/20">
            <div className="text-left">
              <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Diturunkan
              </p>
              <p className="text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                {surah.tempatTurun}
              </p>
            </div>

            <div className="text-center">
              <p
                lang="ar"
                dir="rtl"
                className="font-arabic text-3xl leading-normal text-teal-700 sepia:text-teal-900 dark:text-teal-400"
              >
                {surah.nama}
              </p>
            </div>

            <div className="text-right">
              <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Jumlah
              </p>
              <p className="text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                {surah.jumlahAyat} Ayat
              </p>
            </div>
          </div>

          {showBismillah && (
            <p
              lang="ar"
              dir="rtl"
              className="font-arabic mt-4 text-center text-2xl leading-[2.2] text-slate-900 sm:text-3xl sepia:text-[#2b241c] dark:text-[#f1f0ea]"
            >
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
          )}
        </section>

        {/* Tampilan Baca: Mode Mushaf (default) vs Mode Daftar */}
        {readingView === "mushaf" ? (
          <section
            aria-label="Halaman Mushaf"
            className="rounded-2xl border border-stone-200/80 bg-white px-4 py-6 sm:px-8 sm:py-8 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <p
              lang="ar"
              dir="rtl"
              style={{
                fontSize: `${arabicSize}px`,
                lineHeight: getArabicLineHeight(arabicSize),
              }}
              className="font-arabic text-justify text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
            >
              {surah.ayat.map((ayat) => {
                const isSelected = selectedMushafAyat === ayat.nomorAyat;
                const isPlaying = playingAyat === ayat.nomorAyat;
                const isHighlighted = highlightedAyat === ayat.nomorAyat;
                const hasBookmark = bookmarkLabels.some(
                  (l) =>
                    l.position?.nomor === surah.nomor &&
                    l.position?.ayat === ayat.nomorAyat
                );

                return (
                  <span
                    key={ayat.nomorAyat}
                    id={`ayat-${ayat.nomorAyat}`}
                    onClick={() =>
                      setSelectedMushafAyat(
                        isSelected ? null : ayat.nomorAyat
                      )
                    }
                    className={`cursor-pointer rounded-lg px-0.5 transition ${
                      isHighlighted || isPlaying || isSelected
                        ? "bg-teal-500/15 text-teal-900 dark:bg-teal-400/20 dark:text-teal-200"
                        : hasBookmark
                        ? "underline decoration-amber-500/50 decoration-dotted underline-offset-8"
                        : "hover:bg-stone-100/70 sepia:hover:bg-[#ebe0c5]/60 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    {(() => {
                      if (showTajweed && tajweedMap && tajweedMap[ayat.nomorAyat]) {
                        return (
                          <>
                            {parseTajweedMarkup(tajweedMap[ayat.nomorAyat]).map(
                              (seg, i) =>
                                seg.colorClass ? (
                                  <span key={i} className={`inline ${seg.colorClass}`}>
                                    {seg.text}
                                  </span>
                                ) : (
                                  <span key={i} className="inline">
                                    {seg.text}
                                  </span>
                                )
                            )}
                            <AyatOrnamentMarker number={ayat.nomorAyat} />
                          </>
                        );
                      }
                      const clean = sanitizeArabicText(ayat.teksArab);
                      const lastSpace = clean.lastIndexOf(" ");
                      if (lastSpace === -1) {
                        return (
                          <span className="whitespace-nowrap">
                            {clean}
                            <AyatOrnamentMarker number={ayat.nomorAyat} />
                          </span>
                        );
                      }
                      return (
                        <>
                          {clean.slice(0, lastSpace + 1)}
                          <span className="whitespace-nowrap">
                            {clean.slice(lastSpace + 1)}
                            <AyatOrnamentMarker number={ayat.nomorAyat} />
                          </span>
                        </>
                      );
                    })()}
                  </span>
                );
              })}
            </p>
          </section>
        ) : (
          <section
            aria-label="Daftar Ayat"
            className="divide-y divide-stone-200/80 sepia:divide-[#d8cbb0]/80 dark:divide-white/[0.08]"
          >
            {surah.ayat.map((ayat) => {
              const isPlaying = playingAyat === ayat.nomorAyat;
              const isHighlighted = highlightedAyat === ayat.nomorAyat;
              const labelsOnAyat = bookmarkLabels.filter(
                (l) =>
                  l.position?.nomor === surah.nomor &&
                  l.position?.ayat === ayat.nomorAyat
              );
              const isBookmarked = labelsOnAyat.length > 0;
              const isPopoverOpen = openBookmarkAyat === ayat.nomorAyat;

              return (
                <article
                  key={ayat.nomorAyat}
                  id={`ayat-${ayat.nomorAyat}`}
                  className={`scroll-mt-24 py-5 transition ${
                    isHighlighted || isPlaying
                      ? "bg-teal-500/[0.06] px-2 rounded-xl"
                      : ""
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-teal-600/30 px-2 text-xs font-semibold text-teal-700 dark:border-teal-400/30 dark:text-teal-400">
                      {ayat.nomorAyat}
                    </span>
                    {labelsOnAyat.map((lbl) => (
                      <span
                        key={lbl.id}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${BOOKMARK_COLOR_STYLES[lbl.color].badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${BOOKMARK_COLOR_STYLES[lbl.color].dot}`}
                        />
                        {lbl.name}
                      </span>
                    ))}
                  </div>

                  <p
                    lang="ar"
                    dir="rtl"
                    style={{
                      fontSize: `${arabicSize}px`,
                      lineHeight: getArabicLineHeight(arabicSize),
                    }}
                    className="font-arabic text-right text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                  >
                    {showTajweed && tajweedMap && tajweedMap[ayat.nomorAyat]
                      ? parseTajweedMarkup(tajweedMap[ayat.nomorAyat]).map(
                          (seg, i) =>
                            seg.colorClass ? (
                              <span key={i} className={`inline ${seg.colorClass}`}>
                                {seg.text}
                              </span>
                            ) : (
                              <span key={i} className="inline">
                                {seg.text}
                              </span>
                            )
                        )
                      : sanitizeArabicText(ayat.teksArab)}
                  </p>

                  {showLatin && (
                    <p className="mt-3 text-sm leading-relaxed font-medium text-teal-700 dark:text-teal-400">
                      {ayat.teksLatin}
                    </p>
                  )}

                  {showTranslation && (
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 sepia:text-[#4a3e31] dark:text-slate-300">
                      {ayat.teksIndonesia}
                    </p>
                  )}

                  {/* Ikon aksi minimalis di bagian bawah ayat */}
                  <div className="mt-3.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleAyatAudio(ayat.nomorAyat, ayat.audio)
                      }
                      aria-label={
                        isPlaying
                          ? `Jeda audio ayat ${ayat.nomorAyat}`
                          : `Putar audio ayat ${ayat.nomorAyat}`
                      }
                      title={isPlaying ? "Jeda audio" : "Putar audio"}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                        isPlaying
                          ? "bg-teal-600 text-white"
                          : "text-slate-500 hover:bg-stone-200/70 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-400"
                      }`}
                    >
                      {isPlaying ? (
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                      ) : (
                        <svg className="h-3.5 w-3.5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M8 5.14v14l11-7-11-7z" />
                        </svg>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenBookmarkAyat(
                          isPopoverOpen ? null : ayat.nomorAyat
                        )
                      }
                      aria-label={`Tandai ayat ${ayat.nomorAyat} ke pembatas`}
                      title={isBookmarked ? "Kelola pembatas" : "Tandai pembatas"}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                        isBookmarked
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          : "text-slate-500 hover:bg-stone-200/70 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-400"
                      }`}
                    >
                      <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill={isBookmarked ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setTafsirAyat({
                          nomorAyat: ayat.nomorAyat,
                          teksArab: ayat.teksArab,
                        })
                      }
                      aria-label={`Lihat tafsir ayat ${ayat.nomorAyat}`}
                      title="Lihat tafsir"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-stone-200/70 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-400"
                    >
                      <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const text = `${ayat.teksArab}\n\n"${ayat.teksIndonesia}"\n(QS. ${surah.namaLatin}: ${ayat.nomorAyat})`;
                        try {
                          await navigator.clipboard.writeText(text);
                          setCopiedAyatNum(ayat.nomorAyat);
                          window.setTimeout(
                            () =>
                              setCopiedAyatNum((prev) =>
                                prev === ayat.nomorAyat ? null : prev
                              ),
                            1800
                          );
                        } catch {
                          // Abaikan error clipboard
                        }
                      }}
                      aria-label={`Salin ayat ${ayat.nomorAyat}`}
                      title="Salin ayat"
                      className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-slate-500 transition hover:bg-stone-200/70 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-400"
                    >
                      {copiedAyatNum === ayat.nomorAyat ? (
                        <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                          Tersalin
                        </span>
                      ) : (
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      )}
                    </button>
                  </div>

                  {isPopoverOpen && (
                    <div className="mt-3 rounded-xl border border-stone-200 bg-white p-3.5 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold">
                          Tandai Ayat {ayat.nomorAyat} ke Pembatas
                        </p>
                        <button
                          type="button"
                          onClick={() => setOpenBookmarkAyat(null)}
                          className="text-xs text-slate-400 hover:text-slate-200"
                        >
                          Tutup
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {bookmarkLabels.map((lbl) => {
                          const checked =
                            lbl.position?.nomor === surah.nomor &&
                            lbl.position?.ayat === ayat.nomorAyat;
                          const style = BOOKMARK_COLOR_STYLES[lbl.color];
                          return (
                            <div
                              key={lbl.id}
                              className="inline-flex items-center gap-1"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleLabelBookmark(
                                    lbl.id,
                                    ayat.nomorAyat
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                  checked
                                    ? style.activeBtn
                                    : "border-stone-200 dark:border-white/[0.08]"
                                }`}
                              >
                                <span
                                  className={`h-2 w-2 rounded-full ${style.dot}`}
                                />
                                <span>{lbl.name}</span>
                                {checked && <span>✓</span>}
                              </button>
                              {!lbl.isDefault && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteCustomBookmarkLabel(lbl.id)
                                  }
                                  aria-label={`Hapus ${lbl.name}`}
                                  className="px-1 text-xs text-slate-400 hover:text-rose-400"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-2.5 dark:border-white/[0.06]">
                        <input
                          type="text"
                          value={newLabelName}
                          onChange={(e) => setNewLabelName(e.target.value)}
                          placeholder="Label baru..."
                          maxLength={20}
                          className="min-w-[130px] flex-1 rounded-lg border border-stone-200 bg-transparent px-2.5 py-1 text-xs outline-none dark:border-white/[0.08]"
                        />
                        <div className="flex items-center gap-1">
                          {(
                            [
                              "emerald",
                              "amber",
                              "sky",
                              "rose",
                              "violet",
                            ] as BookmarkColor[]
                          ).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setNewLabelColor(c)}
                              aria-label={`Warna ${c}`}
                              className={`h-4 w-4 rounded-full ${BOOKMARK_COLOR_STYLES[c].dot} ${
                                newLabelColor === c
                                  ? "ring-2 ring-teal-400 ring-offset-1"
                                  : "opacity-60"
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCreateCustomLabel(ayat.nomorAyat)
                          }
                          disabled={!newLabelName.trim()}
                          className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                        >
                          Tambah
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {/* Navigasi Surat Sebelumnya / Selanjutnya */}
        <nav
          aria-label="Navigasi surat"
          className="mt-6 flex items-center justify-between gap-3"
        >
          {surah.suratSebelumnya ? (
            <Link
              href={`/surat/${surah.suratSebelumnya.nomor}`}
              className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              <span>&larr; {surah.suratSebelumnya.namaLatin}</span>
            </Link>
          ) : (
            <div />
          )}

          {surah.suratSelanjutnya ? (
            <Link
              href={`/surat/${surah.suratSelanjutnya.nomor}`}
              className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-200"
            >
              <span>{surah.suratSelanjutnya.namaLatin} &rarr;</span>
            </Link>
          ) : (
            <div />
          )}
        </nav>
      </main>

      {/* Popup Mini saat Ayat diketuk di Mode Mushaf */}
      {selectedMushafObj && (
        <div
          role="dialog"
          aria-label={`Detail Ayat ${selectedMushafObj.nomorAyat}`}
          className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.1] dark:bg-[#181b1e]"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              QS. {surah.namaLatin}: {selectedMushafObj.nomorAyat}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMushafAyat(null)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Tutup
            </button>
          </div>

          {showLatin && (
            <p className="text-xs leading-relaxed font-medium text-teal-700 dark:text-teal-400">
              {selectedMushafObj.teksLatin}
            </p>
          )}
          <p className="mt-1.5 max-h-28 overflow-y-auto text-xs leading-relaxed text-slate-600 sepia:text-[#4a3e31] dark:text-slate-300">
            {selectedMushafObj.teksIndonesia}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-2.5 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() =>
                handleToggleAyatAudio(
                  selectedMushafObj.nomorAyat,
                  selectedMushafObj.audio
                )
              }
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
            >
              {playingAyat === selectedMushafObj.nomorAyat
                ? "Jeda Audio"
                : "Putar Ayat"}
            </button>

            {bookmarkLabels.map((lbl) => {
              const checked =
                lbl.position?.nomor === surah.nomor &&
                lbl.position?.ayat === selectedMushafObj.nomorAyat;
              const style = BOOKMARK_COLOR_STYLES[lbl.color];
              return (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() =>
                    handleToggleLabelBookmark(
                      lbl.id,
                      selectedMushafObj.nomorAyat
                    )
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    checked
                      ? style.activeBtn
                      : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                  <span>{lbl.name}</span>
                  {checked && <span>✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal / Bottom Sheet Pengaturan (dibuka via ikon gerigi) */}
      {showSettingsSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Tampilan Baca"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Pengaturan Baca
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-stone-100 dark:hover:bg-white/5"
              >
                Tutup
              </button>
            </div>

            {/* Mode Tampilan */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Mode Tampilan
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "mushaf", label: "Mode Mushaf" },
                    { id: "list", label: "Mode Daftar" },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => saveReadingView(v.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition ${
                      readingView === v.id
                        ? "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                        : "border-stone-200 text-slate-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ukuran Arab */}
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-300">
                Ukuran Teks Arab
              </p>
              <ArabicFontSizeControl value={arabicSize} />
            </div>

            {/* Saklar Latin & Terjemahan */}
            <div className="space-y-2 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                  Latin / Transliterasi
                </span>
                <button
                  type="button"
                  onClick={() => saveShowLatin(!showLatin)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    showLatin
                      ? "bg-teal-600 text-white"
                      : "bg-stone-200 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                  }`}
                >
                  {showLatin ? "On" : "Off"}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                  Terjemahan Indonesia
                </span>
                <button
                  type="button"
                  onClick={() => saveShowTranslation(!showTranslation)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    showTranslation
                      ? "bg-teal-600 text-white"
                      : "bg-stone-200 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                  }`}
                >
                  {showTranslation ? "On" : "Off"}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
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
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2.5 text-[10px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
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

            {/* Tema */}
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
                    className={`rounded-xl border py-2 text-xs font-semibold transition ${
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

      {/* Modal Tafsir Inline */}
      {tafsirAyat && (
        <TafsirInlineSheet
          surahNumber={surah.nomor}
          surahName={surah.namaLatin}
          ayahNumber={tafsirAyat.nomorAyat}
          arabicText={tafsirAyat.teksArab}
          onClose={() => setTafsirAyat(null)}
        />
      )}

      {/* Modal Lompat Ayat */}
      {showJumpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lompat ke Ayat"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold">
                Lompat ke Ayat ({surah.jumlahAyat} Ayat)
              </h2>
              <button
                type="button"
                onClick={() => setShowJumpModal(false)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Tutup
              </button>
            </div>
            <div className="grid max-h-64 grid-cols-5 gap-2 overflow-y-auto sm:grid-cols-6">
              {surah.ayat.map((a) => (
                <button
                  key={a.nomorAyat}
                  type="button"
                  onClick={() => handleJumpToAyat(a.nomorAyat)}
                  className="rounded-lg border border-stone-200 py-2 text-xs font-semibold hover:border-teal-500 hover:text-teal-600 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:hover:text-teal-400"
                >
                  {a.nomorAyat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Unduh Audio Offline */}
      {confirmAudioDownload && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmAudioDownload(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <h3 className="text-sm font-bold">Simpan Audio Offline?</h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Simpan murottal <strong>{surah.namaLatin}</strong> ({activeQariMeta.name})
              ke dalam aplikasi agar dapat diputar tanpa internet. Perkiraan ukuran:{" "}
              <strong>
                {confirmAudioDownload.exact ? "" : "±"}
                {confirmAudioDownload.bytes < 1024 * 1024
                  ? `${Math.max(1, Math.round(confirmAudioDownload.bytes / 1024))} KB`
                  : `${(confirmAudioDownload.bytes / (1024 * 1024)).toFixed(1)} MB`}
              </strong>
              .
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAudioDownload(null)}
                className="rounded-lg border border-stone-200 px-3.5 py-1.5 text-xs font-semibold dark:border-white/[0.08]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmAudioDownload}
                className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Unduh Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Audio Player Ramping 2 Baris Kompak (anti terpotong di HP) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/95 dark:border-white/[0.08] dark:bg-[#181b1e]/95">
        <div className="mx-auto max-w-3xl px-4 py-2.5">
          {audioFallbackToast && (
            <p className="mb-2 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {audioFallbackToast}
            </p>
          )}
          {downloadNote && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-teal-500/10 px-2.5 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-300">
              <span>{downloadNote}</span>
              {offlineAlt && (
                <button
                  type="button"
                  onClick={() => {
                    const altId = offlineAlt.qoriId;
                    setOfflineAlt(null);
                    setDownloadNote(null);
                    void handleQariChange(altId).then(() => {
                      const el = fullAudioRef.current;
                      if (el) {
                        el.play()
                          .then(() => setIsFullPlaying(true))
                          .catch(() => setIsFullPlaying(false));
                      }
                    });
                  }}
                  className="shrink-0 rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                >
                  Putar {offlineAlt.qoriName.split(" ")[0]}
                </button>
              )}
            </div>
          )}

          {/* Baris 1: Play/Pause + Info Track Lega + Tombol Offline + Minimize */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleFullAudio}
                aria-label={
                  isFullPlaying
                    ? "Jeda murattal surat"
                    : "Putar murattal satu surat penuh"
                }
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition hover:bg-teal-700"
              >
                {isFullPlaying ? (
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                ) : (
                  <svg className="h-3.5 w-3.5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5.14v14l11-7-11-7z" />
                  </svg>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  {surah.namaLatin}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {playingAyat !== null
                    ? `Ayat ${playingAyat} • ${activeAyatQariName ?? activeQariMeta.name}`
                    : isFullPlaying
                    ? `${playingOffline ? "Offline" : "Surat Penuh"} • ${activeQariMeta.name}`
                    : isSavedOffline
                    ? `Tersimpan Offline • ${activeQariMeta.name}`
                    : activeQariMeta.name}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownloadSurahAudio}
                disabled={downloadingAudio}
                aria-label={
                  isSavedOffline
                    ? "Hapus audio offline surat"
                    : "Simpan audio surat untuk offline"
                }
                title={
                  isSavedOffline
                    ? "Tersimpan offline (klik untuk hapus)"
                    : "Simpan audio offline"
                }
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  isSavedOffline
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "border-stone-200 text-slate-600 hover:border-teal-500/40 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300"
                }`}
              >
                {isSavedOffline ? (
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
                onClick={() => setPlayerMinimized((v) => !v)}
                aria-label={
                  playerMinimized
                    ? "Perluas pemutar audio"
                    : "Perkecil pemutar audio"
                }
                title={playerMinimized ? "Perluas" : "Perkecil"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-slate-500 hover:text-slate-200 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-400"
              >
                <svg
                  className={`h-3.5 w-3.5 transition-transform ${
                    playerMinimized ? "rotate-180" : ""
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>
          </div>

          {/* Baris 2: Seek bar & Pemilih Qori' lega */}
          {!playerMinimized && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center gap-2 text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                <span>{formatTime(fullCurrentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={fullDuration || 0}
                  value={fullCurrentTime}
                  onChange={handleSeek}
                  disabled={!fullDuration}
                  aria-label="Posisi audio surat"
                  className="h-1 flex-1 cursor-pointer accent-teal-600 disabled:cursor-default dark:accent-teal-400"
                />
                <span>{formatTime(fullDuration)}</span>
              </div>
              <CustomPicker
                value={qari}
                onChange={(id) => void handleQariChange(id as QariKey)}
                groups={QARI_PICKER_GROUPS}
                ariaLabel="Pilih Qari"
                title="Pilih Qari"
                align="left"
                openDirection="up"
                compact
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
