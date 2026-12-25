"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  fetchDailyAyat,
  getCachedDailyAyat,
  getTwoHourSlotKey,
  type DailyAyatData,
} from "@/lib/dailyAyat";
import { resolveAyahPage } from "@/lib/mushaf";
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
  getStoredSkyPreview,
  parseBookmarkLabels,
  parsePrayerLocation,
  saveCachedPrayerSchedule,
  subscribeStorage,
  type SkyPreview,
} from "@/lib/storage";
import CalmModeModal from "./CalmModeModal";
import DynamicSkyBackground from "./DynamicSkyBackground";
import MobileBottomNav from "./MobileBottomNav";

const CARD_CLASS =
  "relative group flex flex-col items-center justify-center rounded-2xl border border-white/50 bg-white/60 px-3 py-4 text-center backdrop-blur-md transition hover:-translate-y-0.5 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6]/88 dark:border-white/[0.08] dark:bg-[#181b1e]/82";

export default function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [now, setNow] = useState<Date | null>(null);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [carouselResetTick, setCarouselResetTick] = useState(0);
  const [carouselHover, setCarouselHover] = useState(false);
  const [ayatSheetOpen, setAyatSheetOpen] = useState(false);
  const [showCalmMode, setShowCalmMode] = useState(false);

  const [fetchedSchedule, setFetchedSchedule] = useState<PrayerSchedule | null>(
    null
  );
  const [dailyAyat, setDailyAyat] = useState<DailyAyatData | null>(null);
  const [copiedAyat, setCopiedAyat] = useState(false);
  const [openingAyat, setOpeningAyat] = useState(false);

  // Swipe / drag state untuk carousel hero
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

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
  const skyPreview = useSyncExternalStore<SkyPreview>(
    subscribeStorage,
    getStoredSkyPreview,
    () => "auto"
  );

  const location = useMemo(
    () => parsePrayerLocation(rawLocation),
    [rawLocation]
  );
  const timeZone = useMemo(
    () => getIndonesianTimeZone(location.name, location.lon),
    [location.name, location.lon]
  );

  const activeBookmarks = useMemo(() => {
    const labels = parseBookmarkLabels(rawLabels, rawLegacyLastRead);
    return labels.filter((label) => label.position !== null);
  }, [rawLabels, rawLegacyLastRead]);

  // Jam live setiap 1 detik
  useEffect(() => {
    const initTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  const carouselPaused = carouselHover || ayatSheetOpen;

  // Carousel otomatis tiap 7 detik, reset setiap kali digeser/diganti manual
  useEffect(() => {
    if (carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 7000);
    return () => window.clearInterval(timer);
  }, [carouselPaused, carouselResetTick]);

  const goToSlide = (next: 0 | 1) => {
    setActiveSlide(next);
    setCarouselResetTick((t) => t + 1);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    didSwipeRef.current = false;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      didSwipeRef.current = true;
      goToSlide(activeSlide === 0 ? 1 : 0);
    }
  };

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

  const clockParts = useMemo(
    () => (now ? getClockPartsInTimeZone(now, timeZone) : null),
    [now, timeZone]
  );

  const todayKey = now ? formatLocalDateKey(now) : "";
  const slotKey =
    now && clockParts ? getTwoHourSlotKey(now, clockParts.hour) : "";

  const cachedSchedule = todayKey
    ? getCachedPrayerSchedule(todayKey, location.id)
    : null;
  const schedule = cachedSchedule ?? fetchedSchedule;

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
        // Hero tetap tampil tanpa countdown jika jadwal gagal dimuat
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [todayKey, cachedSchedule, location.id, location.lat, location.lon]);

  useEffect(() => {
    if (!slotKey) return;
    const cached = getCachedDailyAyat(slotKey);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cached && !cancelled) {
        setDailyAyat(cached);
        return;
      }
      fetchDailyAyat(slotKey)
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
  }, [slotKey]);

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
      // Abaikan jika clipboard diblokir
    }
  };

  const handleOpenAyatInMushaf = async () => {
    if (!dailyAyat || openingAyat) return;
    setOpeningAyat(true);
    try {
      const page = await resolveAyahPage(
        dailyAyat.nomorSurat,
        dailyAyat.nomorAyat
      );
      router.push(
        `/halaman/${page}?s=${dailyAyat.nomorSurat}&a=${dailyAyat.nomorAyat}`
      );
    } catch {
      router.push(`/surat/${dailyAyat.nomorSurat}?ayat=${dailyAyat.nomorAyat}`);
    } finally {
      setOpeningAyat(false);
    }
  };

  const showLastChips = activeBookmarks.length > 0 || lastMushafPage > 1;

  return (
    <div className="relative min-h-screen pb-24 md:pb-12">
      <DynamicSkyBackground
        hour={clockParts?.hour ?? 12}
        preview={skyPreview}
      />

      {/* Header bersih & tegas di tengah atas (tanpa subjudul Arab) */}
      <header className="relative z-10 px-4 pt-4 pb-1">
        <div className="mx-auto flex max-w-3xl items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo.svg"
            alt="Logo BilalQur'an"
            className="h-10 w-10 rounded-xl shadow-sm"
          />
          <h1 className="font-display hero-text text-3xl font-bold tracking-wide text-slate-900 sm:text-[2.15rem] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            BilalQur&apos;an
          </h1>
        </div>
      </header>

      <main className="relative mx-auto max-w-3xl px-4 pt-2">
        {/* Hero transparan tanpa kotak dengan dukungan swipe horizontal */}
        <section
          aria-label="Ringkasan Waktu dan Ayat Pilihan"
          onMouseEnter={() => setCarouselHover(true)}
          onMouseLeave={() => setCarouselHover(false)}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            pointerStartRef.current = null;
          }}
          style={{ touchAction: "pan-y" }}
          className="relative select-none"
        >
          <div className="hero-scrim pointer-events-none absolute inset-x-[-8%] inset-y-[-6%]" />

          {/* Grid 1x1 bertumpuk: mengunci tinggi agar elemen di bawah 100% diam */}
          <div className="relative grid h-[228px] grid-cols-1 grid-rows-1 items-center sm:h-[236px]">
            {/* Slide 1: Jam & Countdown */}
            <div
              aria-hidden={activeSlide !== 0}
              className={`col-start-1 row-start-1 flex w-full flex-col items-center text-center transition-opacity duration-500 ${
                activeSlide === 0
                  ? "pointer-events-auto opacity-100"
                  : "pointer-events-none opacity-0"
              }`}
            >
              <Link
                href="/jadwal-sholat"
                className="hero-text inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-teal-800 uppercase transition hover:opacity-80 dark:text-teal-300"
              >
                <svg
                  className="h-3.5 w-3.5"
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

              <p className="hero-text mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-6xl sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                {clockParts ? clockParts.formatted : "--:--:--"}
              </p>

              <p className="hero-text mt-1 text-xs font-medium text-slate-700 sm:text-sm sepia:text-[#3b2f24] dark:text-slate-200">
                {now ? formatGregorianDate(now) : "Memuat tanggal..."}
              </p>
              {now && (
                <p className="hero-text text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  {formatHijriDate(now)}
                </p>
              )}

              <Link
                href="/jadwal-sholat"
                className="hero-text mt-2.5 flex flex-col items-center transition hover:opacity-80"
              >
                {nextPrayer ? (
                  <>
                    <span className="text-[11px] font-medium text-slate-700 sepia:text-[#3b2f24] dark:text-slate-200">
                      Menuju <strong>{nextPrayer.label}</strong> (
                      {nextPrayer.time})
                    </span>
                    <span className="font-mono text-xl font-bold tabular-nums text-teal-800 sm:text-2xl dark:text-teal-300">
                      {formatCountdown(nextPrayer.remainingMs)}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                    Lihat Jadwal Sholat &rarr;
                  </span>
                )}
              </Link>
            </div>

            {/* Slide 2: Ayat Pilihan (ringkas, line-clamp-2 agar anti layout shift) */}
            <div
              aria-hidden={activeSlide !== 1}
              className={`col-start-1 row-start-1 flex w-full flex-col items-center text-center transition-opacity duration-500 ${
                activeSlide === 1
                  ? "pointer-events-auto opacity-100"
                  : "pointer-events-none opacity-0"
              }`}
            >
              {dailyAyat ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!didSwipeRef.current) setAyatSheetOpen(true);
                  }}
                  aria-label="Buka opsi Ayat Pilihan"
                  className="hero-text w-full max-w-xl cursor-pointer px-2 transition hover:opacity-90"
                >
                  <span className="text-[11px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                    Ayat Pilihan &bull; {dailyAyat.tema}
                  </span>
                  <span
                    lang="ar"
                    dir="rtl"
                    className="font-arabic mt-1.5 line-clamp-2 block text-center text-2xl leading-[2.05] text-slate-900 sm:text-3xl sepia:text-[#2b241c] dark:text-[#f1f0ea]"
                  >
                    {dailyAyat.teksArab}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-slate-700 sm:text-sm sepia:text-[#3b2f24] dark:text-slate-200">
                    &ldquo;{dailyAyat.teksIndonesia}&rdquo;
                  </span>
                  <span className="mt-1 block text-xs font-semibold text-teal-800 dark:text-teal-300">
                    QS. {dailyAyat.namaLatin}: {dailyAyat.nomorAyat}
                  </span>
                  <span className="mt-1 block text-[10px] text-slate-600/70 dark:text-slate-300/60">
                    Ketuk ayat untuk opsi
                  </span>
                </button>
              ) : (
                <div className="w-full max-w-md space-y-2">
                  <div className="mx-auto h-8 w-5/6 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="mx-auto h-4 w-2/3 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                </div>
              )}
            </div>
          </div>

          {/* Indikator titik */}
          <div className="relative flex items-center justify-center gap-2">
            {[0, 1].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx as 0 | 1)}
                aria-label={
                  idx === 0 ? "Tampilkan Jam & Sholat" : "Tampilkan Ayat Pilihan"
                }
                className={`h-2 rounded-full transition-all ${
                  activeSlide === idx
                    ? "w-6 bg-teal-700 dark:bg-teal-300"
                    : "w-2 bg-slate-500/40 hover:bg-slate-500/70 dark:bg-white/30"
                }`}
              />
            ))}
          </div>
        </section>

        {/* Chip Lanjutkan Terakhir */}
        {showLastChips && (
          <section aria-label="Lanjutkan terakhir" className="mt-5">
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

        {/* Grid Menu Panel 6 kartu: ringkas, ikon tengah, font El Messiri tanpa subteks */}
        <section aria-label="Menu Utama" className="mt-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Link href="/quran" className={`${CARD_CLASS} hover:border-teal-500/50`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600/20 to-teal-500/20 text-teal-700 dark:text-teal-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Baca Qur&apos;an
              </p>
            </Link>

            <Link href="/jadwal-sholat" className={`${CARD_CLASS} hover:border-teal-500/50`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/20 to-sky-500/20 text-teal-700 dark:text-teal-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Jadwal Sholat
              </p>
            </Link>

            <Link href="/kiblat" className={`${CARD_CLASS} hover:border-emerald-500/50`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-amber-500/15 text-emerald-700 dark:text-emerald-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Arah Kiblat
              </p>
            </Link>

            <Link href="/quran?tab=bookmark" className={`${CARD_CLASS} hover:border-amber-500/50`}>
              {activeBookmarks.length > 0 && (
                <span
                  aria-label={`${activeBookmarks.length} pembatas aktif`}
                  className="absolute top-2.5 right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950 shadow-xs"
                >
                  {activeBookmarks.length}
                </span>
              )}
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/20 to-rose-500/15 text-amber-700 dark:text-amber-400">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Pembatas
              </p>
            </Link>

            <button
              type="button"
              onClick={() => setShowCalmMode(true)}
              className={`${CARD_CLASS} hover:border-teal-500/50`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/20 to-teal-500/20 text-indigo-700 dark:text-teal-300">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Mode Tenang
              </p>
            </button>

            <Link
              href="/pengaturan"
              className={`${CARD_CLASS} hover:border-slate-400/60`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-500/20 to-teal-500/15 text-slate-700 dark:text-slate-200">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </span>
              <p className="font-display mt-2 text-sm font-semibold tracking-wide text-slate-900 sm:text-[15px] sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Pengaturan
              </p>
            </Link>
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

      {/* Bottom sheet opsi Ayat Pilihan */}
      {ayatSheetOpen && dailyAyat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Opsi Ayat Pilihan"
          onClick={() => setAyatSheetOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                QS. {dailyAyat.namaLatin}: {dailyAyat.nomorAyat}
              </span>
              <button
                type="button"
                onClick={() => setAyatSheetOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Tutup
              </button>
            </div>

            <p
              lang="ar"
              dir="rtl"
              className="font-arabic text-right text-3xl leading-[2.2] text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
            >
              {dailyAyat.teksArab}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sepia:text-[#4a3e31] dark:text-slate-300">
              &ldquo;{dailyAyat.teksIndonesia}&rdquo;
            </p>
            <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              {dailyAyat.tema}
            </p>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={handleCopyDailyAyat}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-200"
              >
                {copiedAyat ? "Tersalin!" : "Salin Ayat"}
              </button>
              <button
                type="button"
                onClick={handleOpenAyatInMushaf}
                disabled={openingAyat}
                className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {openingAyat ? "Membuka..." : "Buka Surat"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
