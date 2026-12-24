"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  fetchDailyAyat,
  getCachedDailyAyat,
  type DailyAyatData,
} from "@/lib/dailyAyat";
import {
  fetchPrayerScheduleByCityId,
  fetchPrayerScheduleByCoords,
  formatCountdown,
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
  getClockPartsInTimeZone,
  getIndonesianTimeZone,
  getNextPrayer,
  type PrayerSchedule,
} from "@/lib/prayerTimes";
import {
  BOOKMARK_COLOR_STYLES,
  getCachedPrayerSchedule,
  getRawBookmarkLabels,
  getRawLastRead,
  getRawPrayerLocation,
  getStoredLastMushafPage,
  getStoredPrayerOffset,
  getStoredTheme,
  parseBookmarkLabels,
  parsePrayerLocation,
  saveCachedPrayerSchedule,
  saveTheme,
  subscribeStorage,
  type ThemeMode,
} from "@/lib/storage";
import CalmModeModal from "./CalmModeModal";
import DynamicSkyBackground from "./DynamicSkyBackground";
import MobileBottomNav from "./MobileBottomNav";
import ThemeToggle, { applyThemeClass } from "./ThemeToggle";

export default function HomeClient() {
  const searchParams = useSearchParams();
  const [now, setNow] = useState<Date | null>(null);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [showCalmMode, setShowCalmMode] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);

  const [fetchedSchedule, setFetchedSchedule] = useState<PrayerSchedule | null>(
    null
  );
  const [dailyAyat, setDailyAyat] = useState<DailyAyatData | null>(null);
  const [copiedAyat, setCopiedAyat] = useState(false);

  const rawLocation = useSyncExternalStore(
    subscribeStorage,
    getRawPrayerLocation,
    () => null
  );
  const offset = useSyncExternalStore(
    subscribeStorage,
    getStoredPrayerOffset,
    () => 0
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
  const lastMushafPage = useSyncExternalStore(
    subscribeStorage,
    getStoredLastMushafPage,
    () => 1
  );
  const currentTheme = useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    getStoredTheme,
    () => "dark"
  );

  const location = useMemo(
    () => parsePrayerLocation(rawLocation),
    [rawLocation]
  );
  const timeZone = useMemo(
    () => getIndonesianTimeZone(location.name, location.lat ? location.lon : undefined),
    [location.name, location.lat, location.lon]
  );

  const activeBookmarks = useMemo(() => {
    const labels = parseBookmarkLabels(rawLabels, rawLegacyLastRead);
    return labels.filter((label) => label.position !== null);
  }, [rawLabels, rawLegacyLastRead]);

  // Live clock 1s
  useEffect(() => {
    const initTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  // Carousel auto-switch every 7 seconds unless paused
  useEffect(() => {
    if (carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 7000);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  // Open Calm Mode via ?calm=1 or global event
  useEffect(() => {
    if (searchParams.get("calm") === "1") {
      const t = window.setTimeout(() => setShowCalmMode(true), 80);
      return () => window.clearTimeout(t);
    }
  }, [searchParams]);

  useEffect(() => {
    const openCalm = () => setShowCalmMode(true);
    window.addEventListener("bilalquran-open-calm", openCalm);
    return () => window.removeEventListener("bilalquran-open-calm", openCalm);
  }, []);

  const todayKey = now ? formatLocalDateKey(now) : "";
  const cachedSchedule = todayKey
    ? getCachedPrayerSchedule(todayKey, location.id)
    : null;
  const schedule = cachedSchedule ?? fetchedSchedule;

  // Fetch schedule for countdown if not cached
  useEffect(() => {
    if (!todayKey || cachedSchedule) return;
    let cancelled = false;
    const load = async () => {
      try {
        const next =
          location.id === "gps" &&
          typeof location.lat === "number" &&
          typeof location.lon === "number"
            ? (
                await fetchPrayerScheduleByCoords(
                  location.lat,
                  location.lon,
                  new Date()
                )
              ).schedule
            : await fetchPrayerScheduleByCityId(location.id, new Date());

        if (!cancelled) {
          saveCachedPrayerSchedule(todayKey, location.id, next);
          setFetchedSchedule(next);
        }
      } catch {
        // Silent fallback on home hero
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [todayKey, cachedSchedule, location.id, location.lat, location.lon]);

  // Load Ayat Hari Ini
  useEffect(() => {
    if (!todayKey) return;
    const cached = getCachedDailyAyat(todayKey);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cached && !cancelled) {
        setDailyAyat(cached);
        return;
      }
      fetchDailyAyat(new Date())
        .then((data) => {
          if (!cancelled) setDailyAyat(data);
        })
        .catch(() => {
          // Abaikan jika offline
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [todayKey]);

  const clockParts = useMemo(
    () => (now ? getClockPartsInTimeZone(now, timeZone) : null),
    [now, timeZone]
  );

  const nextPrayer = useMemo(() => {
    if (!now || !schedule) return null;
    return getNextPrayer(now, schedule, offset);
  }, [now, schedule, offset]);

  const handleCopyDailyAyat = async () => {
    if (!dailyAyat) return;
    const text = `${dailyAyat.teksArab}\n\n"${dailyAyat.teksIndonesia}"\n(QS. ${dailyAyat.namaLatin}: ${dailyAyat.nomorAyat})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAyat(true);
      window.setTimeout(() => setCopiedAyat(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  const primaryBookmark = activeBookmarks[0] ?? null;

  return (
    <div className="relative min-h-screen pb-24 md:pb-12">
      <DynamicSkyBackground hour={clockParts?.hour ?? 12} />

      {/* Header Ringkas */}
      <header className="sticky top-0 z-20 border-b border-black/[0.06] bg-white/40 backdrop-blur-md sepia:border-[#d8cbb0]/70 sepia:bg-[#f4ecd8]/70 dark:border-white/[0.08] dark:bg-[#111315]/70">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo.svg"
              alt="Logo BilalQur'an"
              className="h-7 w-7 rounded-lg shadow-xs"
            />
            <h1 className="text-base font-bold tracking-tight text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              BilalQur&apos;an
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              aria-label="Informasi dan sumber data"
              title="Info & Sumber"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200/80 bg-white/80 text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e]/90 dark:text-[#f1f0ea]"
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
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {/* Hero Card Glass dengan Carousel 7 Detik */}
        <section
          aria-label="Ringkasan Waktu dan Ayat Hari Ini"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onTouchStart={() => setCarouselPaused(true)}
          onTouchEnd={() => setCarouselPaused(false)}
          className="relative overflow-hidden rounded-3xl border border-white/50 bg-white/65 p-5 shadow-lg backdrop-blur-xl sm:p-6 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/85 dark:border-white/[0.09] dark:bg-[#181b1e]/80"
        >
          <div className="min-h-[175px] sm:min-h-[165px]">
            {activeSlide === 0 ? (
              <div
                key="slide-clock"
                className="animate-bilal-intro flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div>
                  <Link
                    href="/jadwal-sholat"
                    className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/15 px-3 py-1 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-500/25 dark:text-teal-300"
                  >
                    <svg
                      className="h-3 w-3"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>{location.name}</span>
                  </Link>

                  <p className="mt-3 font-mono text-4xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-5xl sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                    {clockParts ? clockParts.formatted : "--:--:--"}
                  </p>

                  <p className="mt-1 text-xs font-medium text-slate-600 sepia:text-[#524336] dark:text-slate-300">
                    {now ? formatGregorianDate(now) : "Memuat tanggal..."}
                  </p>
                  {now && (
                    <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                      {formatHijriDate(now)}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  {nextPrayer ? (
                    <Link
                      href="/jadwal-sholat"
                      className="rounded-2xl border border-teal-600/20 bg-teal-500/10 px-4 py-3 text-left transition hover:bg-teal-500/15 sm:text-right dark:border-teal-400/20"
                    >
                      <p className="text-[11px] font-medium text-slate-600 sepia:text-[#524336] dark:text-slate-300">
                        Menuju <strong>{nextPrayer.label}</strong> (
                        {nextPrayer.time})
                      </p>
                      <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-teal-700 dark:text-teal-300">
                        {formatCountdown(nextPrayer.remainingMs)}
                      </p>
                    </Link>
                  ) : (
                    <Link
                      href="/jadwal-sholat"
                      className="rounded-xl border border-stone-200/80 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/[0.08] dark:text-slate-300"
                    >
                      Lihat Jadwal Sholat &rarr;
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div key="slide-ayat" className="animate-bilal-intro">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      Ayat Hari Ini
                    </span>
                    {dailyAyat && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {dailyAyat.tema}
                      </span>
                    )}
                  </div>
                  {dailyAyat && (
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      QS. {dailyAyat.namaLatin}: {dailyAyat.nomorAyat}
                    </span>
                  )}
                </div>

                {dailyAyat ? (
                  <>
                    <p
                      lang="ar"
                      dir="rtl"
                      className="font-arabic mt-3 line-clamp-2 text-right text-2xl leading-[2.1] text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                    >
                      {dailyAyat.teksArab}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm sepia:text-[#4a3e31] dark:text-slate-300">
                      &ldquo;{dailyAyat.teksIndonesia}&rdquo;
                    </p>
                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleCopyDailyAyat}
                        className="rounded-lg border border-stone-200/80 bg-white/70 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500/40 dark:border-white/[0.08] dark:bg-[#111315]/70 dark:text-slate-200"
                      >
                        {copiedAyat ? "Tersalin!" : "Salin"}
                      </button>
                      <Link
                        href={`/surat/${dailyAyat.nomorSurat}?ayat=${dailyAyat.nomorAyat}`}
                        className="rounded-lg bg-teal-600 px-3 py-1 text-xs font-medium text-white hover:bg-teal-700"
                      >
                        Buka Surat
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="mt-4 space-y-2">
                    <div className="h-7 w-full animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                    <div className="h-4 w-3/4 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Indikator Titik (Dots) */}
          <div className="mt-4 flex items-center justify-center gap-2">
            {[0, 1].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx as 0 | 1)}
                aria-label={
                  idx === 0 ? "Tampilkan Jam & Sholat" : "Tampilkan Ayat Hari Ini"
                }
                className={`h-2 rounded-full transition-all ${
                  activeSlide === idx
                    ? "w-6 bg-teal-600 dark:bg-teal-400"
                    : "w-2 bg-slate-400/50 hover:bg-slate-400 dark:bg-white/25"
                }`}
              />
            ))}
          </div>
        </section>

        {/* Chip Ringkas Lanjutkan Terakhir */}
        {(primaryBookmark?.position || lastMushafPage > 1) && (
          <section aria-label="Lanjutkan terakhir" className="mt-4">
            <div className="flex flex-wrap gap-2">
              {activeBookmarks.map((lbl) => {
                const pos = lbl.position;
                if (!pos) return null;
                const style = BOOKMARK_COLOR_STYLES[lbl.color];
                return (
                  <Link
                    key={lbl.id}
                    href={`/surat/${pos.nomor}?ayat=${pos.ayat}`}
                    className="flex min-w-[165px] flex-1 items-center justify-between gap-3 rounded-2xl border border-white/40 bg-white/60 px-3.5 py-2.5 backdrop-blur-md transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
                  >
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        Lanjutkan {lbl.name}
                      </span>
                      <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                        {pos.namaLatin} &bull; Ayat {pos.ayat}
                      </p>
                    </div>
                    <span className="font-arabic shrink-0 text-lg text-teal-700 dark:text-teal-400">
                      {pos.namaArab}
                    </span>
                  </Link>
                );
              })}

              {lastMushafPage > 1 && (
                <Link
                  href={`/halaman/${lastMushafPage}`}
                  className="flex min-w-[150px] items-center justify-between gap-3 rounded-2xl border border-white/40 bg-white/60 px-3.5 py-2.5 backdrop-blur-md transition hover:border-amber-500/40 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
                >
                  <div>
                    <span className="text-[10px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-400">
                      Mushaf Terakhir
                    </span>
                    <p className="text-xs font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                      Halaman {lastMushafPage}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    &rarr;
                  </span>
                </Link>
              )}
            </div>
          </section>
        )}

        {/* Grid Menu Panel 2 kolom (mobile) / 3 kolom (desktop) */}
        <section aria-label="Menu Utama" className="mt-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Link
              href="/quran"
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-teal-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600/20 to-teal-500/20 text-teal-700 dark:text-teal-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Baca Qur&apos;an
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  114 Surat &amp; 30 Juz
                </p>
              </div>
            </Link>

            <Link
              href={lastMushafPage > 1 ? `/halaman/${lastMushafPage}` : "/quran?tab=halaman"}
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/20 to-teal-500/15 text-amber-700 dark:text-amber-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Halaman Mushaf
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  604 Halaman Standar
                </p>
              </div>
            </Link>

            <Link
              href="/jadwal-sholat"
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-teal-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/20 to-sky-500/20 text-teal-700 dark:text-teal-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Jadwal Sholat
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Imsak &ndash; Isya &amp; Adzan
                </p>
              </div>
            </Link>

            <Link
              href="/kiblat"
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-emerald-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-amber-500/15 text-emerald-700 dark:text-emerald-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Arah Kiblat
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Kompas &amp; Derajat Ka&apos;bah
                </p>
              </div>
            </Link>

            <Link
              href="/quran?tab=bookmark"
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/20 to-rose-500/15 text-amber-700 dark:text-amber-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Pembatas
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  {activeBookmarks.length} label aktif
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setShowCalmMode(true)}
              className="group flex flex-col justify-between rounded-2xl border border-white/50 bg-white/65 p-4 text-left backdrop-blur-md transition hover:-translate-y-0.5 hover:border-teal-500/50 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/90 dark:border-white/[0.08] dark:bg-[#181b1e]/85"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/20 to-teal-500/20 text-indigo-700 dark:text-teal-300">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              </span>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Mode Tenang
                </p>
                <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Layar fokus &amp; ayat
                </p>
              </div>
            </button>
          </div>
        </section>
      </main>

      <MobileBottomNav active="home" />

      {showCalmMode && now && (
        <CalmModeModal
          isOpen={showCalmMode}
          onClose={() => setShowCalmMode(false)}
          now={now}
          locationName={location.name}
          nextPrayer={nextPrayer}
        />
      )}

      {/* Modal Info & Sumber */}
      {showInfoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Informasi dan Sumber Data"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Pengaturan &amp; Sumber Data
              </h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-stone-100 dark:hover:bg-white/5"
              >
                Tutup
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 sepia:text-[#2b241c] dark:text-slate-200">
                Tema Tampilan
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "dark", label: "Gelap Matte" },
                    { id: "sepia", label: "Kertas / Sepia" },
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
                        : "border-stone-200 bg-stone-50 text-slate-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5 text-xs leading-relaxed text-slate-600 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#4a3e31] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-300">
              <p className="font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Sumber Data BilalQur&apos;an
              </p>
              <p>
                &bull; <strong>Mode Surat &amp; Audio:</strong> API publik{" "}
                <strong>equran.id v2</strong>.
              </p>
              <p>
                &bull; <strong>Mode Mushaf 604 Halaman:</strong> API{" "}
                <strong>api.alquran.cloud</strong> (edisi{" "}
                <code>quran-uthmani</code>).
              </p>
              <p>
                &bull; <strong>Jadwal Sholat:</strong> Standar{" "}
                <strong>Kemenag RI</strong> (via MyQuran &amp; Aladhan).
              </p>
              <p className="border-t border-stone-200/70 pt-2 text-[11px] text-amber-700 dark:border-white/[0.06] dark:text-amber-300">
                Catatan: Untuk kepastian hafalan (hifdz) dan waqaf-ibtida,
                tetap rujuk mushaf cetak ter-tashih.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
