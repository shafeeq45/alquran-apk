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
import DynamicSkyBackground, {
  getSkyPhaseByPrayerTimes,
  type SkyPhase,
} from "./DynamicSkyBackground";
import MobileBottomNav from "./MobileBottomNav";
import TafsirInlineSheet from "./TafsirInlineSheet";

const SKY_ACCENT_STYLES: Record<
  SkyPhase,
  {
    eyebrow: string;
    hairline: string;
    star: string;
    pill: string;
    backlight: string;
  }
> = {
  pagi: {
    eyebrow: "text-amber-800/90 sepia:text-[#8c4a2e] dark:text-[#f3c69f]",
    hairline:
      "from-transparent via-amber-600/45 to-transparent dark:via-[#f3c69f]/50",
    star: "text-amber-700/80 sepia:text-[#a65a3c] dark:text-[#f3c69f]/85",
    pill: "border-amber-700/25 bg-white/30 text-amber-900 hover:border-amber-600/45 sepia:border-[#a65a3c]/30 sepia:bg-[#fbf5e6]/40 sepia:text-[#6b3620] dark:border-[#f3c69f]/25 dark:bg-white/5 dark:text-[#f3c69f] dark:hover:border-[#f3c69f]/45",
    backlight:
      "bg-[radial-gradient(ellipse_at_center,rgba(255,214,170,0.28)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(243,198,159,0.14)_0%,transparent_70%)]",
  },
  siang: {
    eyebrow: "text-teal-800/90 sepia:text-[#8c4a2e] dark:text-[#d8f3ef]",
    hairline:
      "from-transparent via-teal-600/40 to-transparent dark:via-[#99f6e4]/45",
    star: "text-teal-700/75 sepia:text-[#a65a3c] dark:text-[#99f6e4]/85",
    pill: "border-teal-700/25 bg-white/35 text-teal-900 hover:border-teal-600/45 sepia:border-[#a65a3c]/30 sepia:bg-[#fbf5e6]/40 sepia:text-[#6b3620] dark:border-[#d8f3ef]/25 dark:bg-white/5 dark:text-[#d8f3ef] dark:hover:border-[#99f6e4]/45",
    backlight:
      "bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.42)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(153,246,228,0.1)_0%,transparent_70%)]",
  },
  sore: {
    eyebrow: "text-orange-800/90 sepia:text-[#8c4a2e] dark:text-[#f6be78]",
    hairline:
      "from-transparent via-orange-600/45 to-transparent dark:via-[#f6be78]/50",
    star: "text-orange-700/80 sepia:text-[#a65a3c] dark:text-[#f6be78]/85",
    pill: "border-orange-700/25 bg-white/30 text-orange-950 hover:border-orange-600/45 sepia:border-[#a65a3c]/30 sepia:bg-[#fbf5e6]/40 sepia:text-[#6b3620] dark:border-[#f6be78]/25 dark:bg-white/5 dark:text-[#f6be78] dark:hover:border-[#f6be78]/45",
    backlight:
      "bg-[radial-gradient(ellipse_at_center,rgba(255,180,115,0.28)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(246,190,120,0.14)_0%,transparent_70%)]",
  },
  malam: {
    eyebrow: "text-amber-800/90 sepia:text-[#8c4a2e] dark:text-[#e8c97a]",
    hairline:
      "from-transparent via-amber-600/40 to-transparent dark:via-[#e8c97a]/45",
    star: "text-amber-700/75 sepia:text-[#a65a3c] dark:text-[#e8c97a]/85",
    pill: "border-amber-700/25 bg-white/25 text-amber-900 hover:border-amber-600/45 sepia:border-[#a65a3c]/30 sepia:bg-[#fbf5e6]/40 sepia:text-[#6b3620] dark:border-[#e8c97a]/25 dark:bg-white/5 dark:text-[#e8c97a] dark:hover:border-[#e8c97a]/45",
    backlight:
      "bg-[radial-gradient(ellipse_at_center,rgba(232,201,122,0.18)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(232,201,122,0.11)_0%,transparent_70%)]",
  },
};

function getAdaptiveAyatStyle(arabicText: string): {
  fontSize: string;
  lineHeight: string;
} {
  const len = arabicText.length;
  if (len <= 60) {
    return { fontSize: "clamp(1.3rem, 3vw, 1.8rem)", lineHeight: "1.85" };
  }
  if (len <= 110) {
    return { fontSize: "clamp(1.12rem, 2.4vw, 1.42rem)", lineHeight: "1.8" };
  }
  return { fontSize: "clamp(1.02rem, 2vw, 1.22rem)", lineHeight: "1.75" };
}

const MENU_BTN_CLASS =
  "relative flex min-h-[44px] w-full items-center justify-center rounded-xl border border-black/[0.08] bg-white/50 px-11 py-2.5 backdrop-blur-md transition hover:border-teal-600/40 hover:bg-white/70 active:scale-[0.99] sepia:border-[#a65a3c]/25 sepia:bg-[#fbf5e6]/60 sepia:hover:bg-[#fbf5e6]/80 dark:border-white/[0.12] dark:bg-[#181b1e]/55 dark:hover:border-teal-400/40 dark:hover:bg-[#181b1e]/75";

const MENU_ICON_CLASS =
  "pointer-events-none absolute left-3.5 h-4 w-4 text-teal-700/80 sepia:text-[#8c4a2e] dark:text-teal-300/80";

const MENU_LABEL_CLASS =
  "font-display text-[15px] font-semibold tracking-wide text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]";

export default function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [now, setNow] = useState<Date | null>(null);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [carouselResetTick, setCarouselResetTick] = useState(0);
  const [carouselHover, setCarouselHover] = useState(false);
  const [ayatSheetOpen, setAyatSheetOpen] = useState(false);
  const [showTafsirSheet, setShowTafsirSheet] = useState(false);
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

  const activeSkyPhase: SkyPhase = useMemo(() => {
    if (skyPreview !== "auto") return skyPreview;
    return getSkyPhaseByPrayerTimes(
      clockParts?.hour ?? 12,
      clockParts?.minute ?? 0,
      schedule,
      offset
    );
  }, [skyPreview, clockParts?.hour, clockParts?.minute, schedule, offset]);

  const skyAccent = SKY_ACCENT_STYLES[activeSkyPhase];
  const adaptiveAyatStyle = useMemo(
    () =>
      dailyAyat
        ? getAdaptiveAyatStyle(dailyAyat.teksArab)
        : getAdaptiveAyatStyle(""),
    [dailyAyat]
  );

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
        minute={clockParts?.minute ?? 0}
        preview={skyPreview}
        schedule={schedule}
        offsetMinutes={offset}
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

          {/* Grid 1x1 bertumpuk dengan tinggi tetap (anti layout shift) */}
          <div className="relative grid h-[258px] grid-cols-1 grid-rows-1 items-center overflow-hidden sm:h-[268px]">
            {/* Slide 1: Jam & Countdown */}
            <div
              aria-hidden={activeSlide !== 0}
              className={`col-start-1 row-start-1 flex w-full flex-col items-center text-center transition-opacity duration-[400ms] ease-out ${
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

              <p className="hero-text mt-1.5 font-mono text-5xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-6xl sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                {clockParts ? clockParts.formatted : "--:--:--"}
              </p>

              <p className="hero-text mt-1.5 text-xs font-medium text-slate-700 sm:text-sm sepia:text-[#3b2f24] dark:text-slate-200">
                {now ? formatGregorianDate(now) : "Memuat tanggal..."}
              </p>
              {now && (
                <p className="hero-text text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  {formatHijriDate(now)}
                </p>
              )}

              {/* Garis pemisah tipis serasi dengan Slide 2 */}
              <div
                aria-hidden="true"
                className="mt-2.5 flex w-28 items-center gap-2 opacity-75"
              >
                <span className={`h-px flex-1 bg-gradient-to-r ${skyAccent.hairline}`} />
                <span className={`text-[9px] leading-none ${skyAccent.star}`}>✦</span>
                <span className={`h-px flex-1 bg-gradient-to-l ${skyAccent.hairline}`} />
              </div>

              <Link
                href="/jadwal-sholat"
                className="hero-text mt-2 flex flex-col items-center transition hover:opacity-80"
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

            {/* Slide 2: Ayat Pilihan (editorial minimalis, mengambang transparan, anti-terpotong) */}
            <div
              aria-hidden={activeSlide !== 1}
              className={`col-start-1 row-start-1 flex h-full w-full flex-col items-center justify-center px-3 text-center transition-opacity duration-[400ms] ease-out ${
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
                  className="group relative flex w-full max-w-2xl cursor-pointer flex-col items-center justify-center transition-transform duration-300 active:scale-[0.985]"
                >
                  {/* Pendar backlight atmosfer tanpa kotak/border */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-x-4 -inset-y-3 rounded-full transition-opacity duration-300 group-hover:opacity-100 ${skyAccent.backlight}`}
                  />

                  {/* Eyebrow label tipis */}
                  <span
                    className={`font-display hero-text relative shrink-0 text-[10px] font-semibold tracking-[0.18em] uppercase sm:text-[10.5px] ${skyAccent.eyebrow}`}
                  >
                    Ayat Pilihan &bull; {dailyAyat.tema}
                  </span>

                  {/* Teks Arab adaptif dengan Amiri & text-balance anti-orphan */}
                  <p
                    lang="ar"
                    dir="rtl"
                    style={{
                      fontSize: adaptiveAyatStyle.fontSize,
                      lineHeight: adaptiveAyatStyle.lineHeight,
                      textWrap: "balance",
                    }}
                    className="font-amiri ayat-glow-text relative mt-2 w-full text-center font-normal text-slate-900 sepia:text-[#2b241c] dark:text-[#f7f4ec]"
                  >
                    {dailyAyat.teksArab}
                  </p>

                  {/* Divider hairline simetris dengan aksen bintang kecil */}
                  <div
                    aria-hidden="true"
                    className="relative my-2 flex w-36 shrink-0 items-center gap-2 sm:w-44"
                  >
                    <span
                      className={`h-px flex-1 bg-gradient-to-r ${skyAccent.hairline}`}
                    />
                    <span className={`text-[9px] leading-none ${skyAccent.star}`}>
                      ✦
                    </span>
                    <span
                      className={`h-px flex-1 bg-gradient-to-l ${skyAccent.hairline}`}
                    />
                  </div>

                  {/* Terjemahan puitis kalem (line-clamp-2 rapi) */}
                  <p className="hero-text relative line-clamp-2 max-w-xl text-[12px] leading-snug italic text-slate-700/90 sm:text-[13px] sepia:text-[#3b2f24]/90 dark:text-white/80">
                    &ldquo;{dailyAyat.teksIndonesia}&rdquo;
                  </p>

                  {/* Micro-pill referensi surat (shrink-0, selalu utuh di atas dots) */}
                  <div className="relative mt-2.5 flex shrink-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-px w-4 bg-gradient-to-r ${skyAccent.hairline}`}
                    />
                    <span
                      className={`font-display inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wider backdrop-blur-xs transition ${skyAccent.pill}`}
                    >
                      QS. {dailyAyat.namaLatin}: {dailyAyat.nomorAyat}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-px w-4 bg-gradient-to-l ${skyAccent.hairline}`}
                    />
                  </div>
                </button>
              ) : (
                <div className="w-full max-w-md space-y-2">
                  <div className="mx-auto h-7 w-5/6 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="mx-auto h-4 w-2/3 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Baris titik indikator DI LUAR container slide yang bertumpuk */}
        <div className="relative mt-2.5 flex items-center justify-center gap-2">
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

        {/* Chip Lanjutkan Terakhir (lebar sama dengan tumpukan menu) */}
        {showLastChips && (
          <section
            aria-label="Lanjutkan terakhir"
            className="mx-auto mt-4 max-w-sm space-y-2 sm:max-w-md"
          >
            {activeBookmarks.map((lbl) => {
              const pos = lbl.position;
              if (!pos) return null;
              const style = BOOKMARK_COLOR_STYLES[lbl.color];
              return (
                <Link
                  key={lbl.id}
                  href={`/surat/${pos.nomor}?ayat=${pos.ayat}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white/50 px-3.5 py-2 backdrop-blur-md transition hover:border-teal-500/40 sepia:border-[#a65a3c]/25 sepia:bg-[#fbf5e6]/65 dark:border-white/[0.1] dark:bg-[#181b1e]/55"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-600 uppercase dark:text-slate-400">
                      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                      Lanjutkan {lbl.name}
                    </span>
                    <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                      {pos.namaLatin} &bull; Ayat {pos.ayat}
                    </p>
                  </div>
                  <span className="font-arabic shrink-0 text-lg leading-none text-teal-700 dark:text-teal-400">
                    {pos.namaArab}
                  </span>
                </Link>
              );
            })}

            {lastMushafPage > 1 && (
              <Link
                href={`/halaman/${lastMushafPage}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white/50 px-3.5 py-2 backdrop-blur-md transition hover:border-amber-500/40 sepia:border-[#a65a3c]/25 sepia:bg-[#fbf5e6]/65 dark:border-white/[0.1] dark:bg-[#181b1e]/55"
              >
                <span className="text-[11px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                  Mushaf Terakhir &bull; Hal. {lastMushafPage}
                </span>
                <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  &rarr;
                </span>
              </Link>
            )}
          </section>
        )}

        {/* Tumpukan Vertikal 7 Menu Panel (ramping, kaca tipis, font El Messiri) */}
        <section
          aria-label="Menu Utama"
          className="mx-auto mt-4 flex max-w-sm flex-col gap-2 sm:max-w-md"
        >
          <Link href="/quran" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Baca Qur&apos;an</span>
          </Link>

          <Link href="/tafsir" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
              <path d="M9 7h6M9 11h6" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Tafsir Al-Qur&apos;an</span>
          </Link>

          <Link href="/jadwal-sholat" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Jadwal Sholat</span>
          </Link>

          <Link href="/kiblat" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Arah Kiblat</span>
          </Link>

          <Link href="/quran?tab=bookmark" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Pembatas</span>
            {activeBookmarks.length > 0 && (
              <span
                aria-label={`${activeBookmarks.length} pembatas aktif`}
                className="absolute right-3.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950 shadow-xs"
              >
                {activeBookmarks.length}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setShowCalmMode(true)}
            className={MENU_BTN_CLASS}
          >
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Mode Tenang</span>
          </button>

          <Link href="/pengaturan" className={MENU_BTN_CLASS}>
            <svg className={MENU_ICON_CLASS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span className={MENU_LABEL_CLASS}>Pengaturan</span>
          </Link>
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

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={handleCopyDailyAyat}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-500/40 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-200"
              >
                {copiedAyat ? "Tersalin!" : "Salin Ayat"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAyatSheetOpen(false);
                  setShowTafsirSheet(true);
                }}
                className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              >
                Lihat Tafsir
              </button>
              <button
                type="button"
                onClick={handleOpenAyatInMushaf}
                disabled={openingAyat}
                className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {openingAyat ? "Membuka..." : "Buka di Mushaf"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTafsirSheet && dailyAyat && (
        <TafsirInlineSheet
          surahNumber={dailyAyat.nomorSurat}
          surahName={dailyAyat.namaLatin}
          ayahNumber={dailyAyat.nomorAyat}
          arabicText={dailyAyat.teksArab}
          onClose={() => setShowTafsirSheet(false)}
        />
      )}
    </div>
  );
}
