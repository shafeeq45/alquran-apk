"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ALARM_TRIGGER_EVENT } from "@/lib/alarm";
import { QARI_LIST, type QariKey, type SurahDetail } from "@/lib/quran";
import {
  BOOKMARK_COLOR_STYLES,
  clearBookmarkForLabel,
  createCustomBookmarkLabel,
  deleteCustomBookmarkLabel,
  getRawBookmarkLabels,
  getRawLastRead,
  getStoredArabicSize,
  getStoredQari,
  getStoredShowLatin,
  parseBookmarkLabels,
  saveArabicSize,
  saveQari,
  saveShowLatin,
  setBookmarkForLabel,
  subscribeStorage,
  type ArabicFontSize,
  type BookmarkColor,
} from "@/lib/storage";
import ThemeToggle from "./ThemeToggle";

interface SurahDetailClientProps {
  surah: SurahDetail;
}

const ARABIC_SIZE_CLASSES: Record<ArabicFontSize, string> = {
  sm: "text-2xl leading-[2.2]",
  md: "text-3xl sm:text-[2.15rem] leading-[2.3]",
  lg: "text-4xl sm:text-[2.75rem] leading-[2.45]",
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function SurahDetailClient({ surah }: SurahDetailClientProps) {
  const searchParams = useSearchParams();
  const [highlightedAyat, setHighlightedAyat] = useState<number | null>(null);
  const [openBookmarkAyat, setOpenBookmarkAyat] = useState<number | null>(null);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<BookmarkColor>("rose");

  const showLatin = useSyncExternalStore(
    subscribeStorage,
    getStoredShowLatin,
    () => true
  );
  const arabicSize = useSyncExternalStore<ArabicFontSize>(
    subscribeStorage,
    getStoredArabicSize,
    () => "md"
  );
  const qari = useSyncExternalStore<QariKey>(
    subscribeStorage,
    getStoredQari,
    () => "05"
  );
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

  // Scroll & highlight otomatis jika ada query ?ayat=N
  useEffect(() => {
    const ayatParam = Number(searchParams.get("ayat"));
    if (!Number.isInteger(ayatParam) || ayatParam < 1 || ayatParam > surah.jumlahAyat) {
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

  const handleToggleLatin = () => {
    saveShowLatin(!showLatin);
  };

  const handleArabicSizeChange = (size: ArabicFontSize) => {
    saveArabicSize(size);
  };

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
        artwork: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      });
      navigator.mediaSession.playbackState = "playing";
    } else if (playingAyat !== null) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `QS. ${surah.namaLatin} • Ayat ${playingAyat}`,
        artist: qariName,
        album: "BilalQur'an",
        artwork: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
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

  const handleToggleAyatAudio = (ayatNumber: number, audioMap: Record<string, string>) => {
    const ayatEl = ayatAudioRef.current;
    if (!ayatEl) return;

    if (playingAyat === ayatNumber) {
      stopAyatAudio();
      return;
    }

    const url = audioMap[qari] || audioMap["05"] || Object.values(audioMap)[0];
    if (!url) return;

    stopFullAudio();
    ayatEl.src = url;
    setPlayingAyat(ayatNumber);
    ayatEl.play().catch(() => {
      setPlayingAyat(null);
    });
  };

  const handleToggleFullAudio = () => {
    const fullEl = fullAudioRef.current;
    if (!fullEl) return;

    if (isFullPlaying) {
      stopFullAudio();
      return;
    }

    stopAyatAudio();
    const url =
      surah.audioFull[qari] ||
      surah.audioFull["05"] ||
      Object.values(surah.audioFull)[0];
    if (!url) return;

    if (fullEl.src !== url) {
      fullEl.src = url;
    }

    fullEl
      .play()
      .then(() => setIsFullPlaying(true))
      .catch(() => setIsFullPlaying(false));
  };

  const handleQariChange = (nextQari: QariKey) => {
    saveQari(nextQari);

    // Stop per-ayat audio when switching qari
    if (playingAyat !== null) {
      stopAyatAudio();
    }

    // Update full audio source smoothly
    const fullEl = fullAudioRef.current;
    if (fullEl) {
      const wasPlaying = isFullPlaying;
      const nextUrl = surah.audioFull[nextQari];
      if (nextUrl) {
        fullEl.pause();
        fullEl.src = nextUrl;
        setFullCurrentTime(0);
        setFullDuration(0);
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

  const showBismillah = surah.nomor !== 1 && surah.nomor !== 9;

  return (
    <div className="min-h-screen pb-36">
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

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                {surah.nomor}. {surah.namaLatin}
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {surah.arti} • {surah.tempatTurun} • {surah.jumlahAyat} Ayat
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {/* Surah Info Banner */}
        <section className="mb-5 rounded-2xl border border-teal-700/15 bg-gradient-to-br from-teal-700 to-emerald-800 p-5 text-center text-white shadow-sm dark:border-teal-500/20 dark:from-teal-900 dark:to-slate-800">
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic text-3xl leading-relaxed text-teal-50"
          >
            {surah.nama}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">
            {surah.namaLatin}
          </h2>
          <p className="mt-0.5 text-sm text-teal-100">
            {surah.arti} • {surah.tempatTurun} • {surah.jumlahAyat} Ayat
          </p>
          {showBismillah && (
            <p
              lang="ar"
              dir="rtl"
              className="font-arabic mt-4 border-t border-white/15 pt-4 text-2xl leading-loose text-white"
            >
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
          )}
        </section>

        {/* Reading Settings Bar */}
        <section
          aria-label="Pengaturan bacaan"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-800/70"
        >
          <button
            type="button"
            onClick={handleToggleLatin}
            aria-pressed={showLatin}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              showLatin
                ? "border-teal-600/30 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-950/70 dark:text-teal-300"
                : "border-stone-200 bg-stone-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            <span>{showLatin ? "Sembunyikan Latin" : "Tampilkan Latin"}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">
              Ukuran Arab:
            </span>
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
                onClick={() => handleArabicSizeChange(opt.key)}
                aria-pressed={arabicSize === opt.key}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  arabicSize === opt.key
                    ? "bg-teal-700 text-white dark:bg-teal-600"
                    : "bg-stone-100 text-slate-600 hover:bg-stone-200 dark:bg-slate-700/70 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Ayat List */}
        <section className="space-y-4">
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
                className={`relative scroll-mt-20 rounded-2xl border p-4 sm:p-5 transition ${
                  isHighlighted
                    ? "border-teal-500 bg-teal-50/70 ring-2 ring-teal-500/30 dark:border-teal-400 dark:bg-teal-950/50"
                    : isPlaying
                    ? "border-teal-600/50 bg-teal-50/40 shadow-sm dark:border-teal-400/40 dark:bg-teal-950/30"
                    : isBookmarked
                    ? "border-amber-500/40 bg-amber-50/30 dark:border-amber-400/30 dark:bg-amber-950/15"
                    : "border-stone-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-800/70"
                }`}
              >
                {/* Ayat Action Bar */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3 dark:border-slate-700/60">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-teal-50 px-2 text-xs font-bold text-teal-800 dark:bg-teal-950/80 dark:text-teal-300">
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

                  <div className="flex items-center gap-2">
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
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        isPlaying
                          ? "border-teal-600 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600"
                          : "border-stone-200 bg-stone-50 text-slate-700 hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
                      }`}
                    >
                      {isPlaying ? (
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                      ) : (
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M8 5.14v14l11-7-11-7z" />
                        </svg>
                      )}
                      <span>{isPlaying ? "Jeda" : "Putar"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenBookmarkAyat(
                          isPopoverOpen ? null : ayat.nomorAyat
                        )
                      }
                      aria-expanded={isPopoverOpen}
                      aria-label={`Tandai ayat ${ayat.nomorAyat} ke pembatas`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        isBookmarked
                          ? "border-amber-500/40 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-950/60 dark:text-amber-300"
                          : "border-stone-200 bg-stone-50 text-slate-700 hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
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
                        aria-hidden="true"
                      >
                        <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                      </svg>
                      <span>{isBookmarked ? "Pembatas" : "Tandai"}</span>
                    </button>
                  </div>
                </div>

                {/* Multi-Bookmark Popover */}
                {isPopoverOpen && (
                  <div className="mb-4 rounded-xl border border-stone-200 bg-stone-50/95 p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-900/90">
                    <div className="mb-2.5 flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Tandai Ayat {ayat.nomorAyat} ke Pembatas
                      </p>
                      <button
                        type="button"
                        onClick={() => setOpenBookmarkAyat(null)}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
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
                              aria-pressed={checked}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                checked
                                  ? style.activeBtn
                                  : "border-stone-200 bg-white text-slate-700 hover:border-stone-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${style.dot}`}
                              />
                              <span>{lbl.name}</span>
                              {checked && <span className="text-[10px]">✓</span>}
                            </button>
                            {!lbl.isDefault && (
                              <button
                                type="button"
                                onClick={() =>
                                  deleteCustomBookmarkLabel(lbl.id)
                                }
                                title={`Hapus label ${lbl.name}`}
                                aria-label={`Hapus label ${lbl.name}`}
                                className="rounded-md p-1 text-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Tambah Label Custom */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200/80 pt-2.5 dark:border-slate-700/70">
                      <input
                        type="text"
                        value={newLabelName}
                        onChange={(e) => setNewLabelName(e.target.value)}
                        placeholder="Label baru (mis. Tadabbur)"
                        maxLength={20}
                        className="min-w-[140px] flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                            aria-label={`Pilih warna ${c}`}
                            className={`h-5 w-5 rounded-full ${BOOKMARK_COLOR_STYLES[c].dot} ${
                              newLabelColor === c
                                ? "ring-2 ring-slate-800 ring-offset-1 dark:ring-white"
                                : "opacity-60 hover:opacity-100"
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCreateCustomLabel(ayat.nomorAyat)}
                        disabled={!newLabelName.trim()}
                        className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-40 dark:bg-teal-600"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                )}

                {/* Arabic Text */}
                <p
                  lang="ar"
                  dir="rtl"
                  className={`font-arabic text-right text-slate-900 dark:text-slate-50 ${ARABIC_SIZE_CLASSES[arabicSize]}`}
                >
                  {ayat.teksArab}
                </p>

                {/* Latin Transliteration */}
                {showLatin && (
                  <p className="mt-4 text-sm leading-relaxed font-medium text-teal-800 dark:text-teal-300">
                    {ayat.teksLatin}
                  </p>
                )}

                {/* Indonesian Translation */}
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {ayat.teksIndonesia}
                </p>
              </article>
            );
          })}
        </section>

        {/* Previous / Next Surah Navigation */}
        <nav
          aria-label="Navigasi surat"
          className="mt-6 flex items-center justify-between gap-3"
        >
          {surah.suratSebelumnya ? (
            <Link
              href={`/surat/${surah.suratSebelumnya.nomor}`}
              className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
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
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span>{surah.suratSebelumnya.namaLatin}</span>
            </Link>
          ) : (
            <div />
          )}

          {surah.suratSelanjutnya ? (
            <Link
              href={`/surat/${surah.suratSelanjutnya.nomor}`}
              className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300"
            >
              <span>{surah.suratSelanjutnya.namaLatin}</span>
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </Link>
          ) : (
            <div />
          )}
        </nav>
      </main>

      {/* Floating Full-Surah Audio Player */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto max-w-3xl px-4 py-3">
          {/* Progress bar */}
          <div className="mb-2 flex items-center gap-2.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            <span>{formatTime(fullCurrentTime)}</span>
            <input
              type="range"
              min={0}
              max={fullDuration || 0}
              value={fullCurrentTime}
              onChange={handleSeek}
              disabled={!fullDuration}
              aria-label="Posisi audio surat"
              className="h-1.5 flex-1 cursor-pointer accent-teal-700 disabled:cursor-default dark:accent-teal-400"
            />
            <span>{formatTime(fullDuration)}</span>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={handleToggleFullAudio}
                aria-label={
                  isFullPlaying
                    ? "Jeda murattal surat"
                    : "Putar murattal satu surat penuh"
                }
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white shadow-xs transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {isFullPlaying ? (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                ) : (
                  <svg
                    className="h-4 w-4 translate-x-0.5"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5.14v14l11-7-11-7z" />
                  </svg>
                )}
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Murattal {surah.namaLatin}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {isFullPlaying ? "Sedang memutar..." : "Satu surat penuh"}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <label htmlFor="qari-select" className="sr-only">
                Pilih Qari
              </label>
              <select
                id="qari-select"
                value={qari}
                onChange={(e) => handleQariChange(e.target.value as QariKey)}
                className="max-w-[165px] sm:max-w-[220px] rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-teal-400"
              >
                {QARI_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id} - {item.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
