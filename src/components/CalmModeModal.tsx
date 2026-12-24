"use client";

import { useEffect, useState } from "react";
import {
  formatCountdown,
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
  type NextPrayerInfo,
} from "@/lib/prayerTimes";
import SkyVisual from "./SkyVisual";

interface DailyAyah {
  date: string;
  surahName: string;
  surahNumber: number;
  ayahNumber: number;
  teksArab: string;
  teksIndonesia: string;
}

const FALLBACK_DAILY_AYAH: DailyAyah = {
  date: "",
  surahName: "Ar-Ra'd",
  surahNumber: 13,
  ayahNumber: 28,
  teksArab: "أَلَا بِذِكْرِ اللّٰهِ تَطْمَئِنُّ الْقُلُوْبُ",
  teksIndonesia:
    "Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.",
};

const DAILY_AYAH_KEY = "alquran_daily_ayah";

// Daftar surat pilihan pendek/menenangkan untuk ayat harian acak
const FEATURED_SURAHS = [1, 13, 55, 67, 78, 87, 93, 94, 97, 103, 112];

interface CalmModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  now: Date;
  locationName: string;
  nextPrayer: NextPrayerInfo | null;
}

export default function CalmModeModal({
  isOpen,
  onClose,
  now,
  locationName,
  nextPrayer,
}: CalmModeModalProps) {
  const [dailyAyah, setDailyAyah] = useState<DailyAyah>(() => {
    if (typeof window === "undefined") return FALLBACK_DAILY_AYAH;
    try {
      const todayKey = formatLocalDateKey(new Date());
      const cachedRaw = window.localStorage.getItem(DAILY_AYAH_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as DailyAyah;
        if (parsed.date === todayKey && parsed.teksArab) {
          return parsed;
        }
      }
    } catch {
      // Abaikan error storage
    }
    return FALLBACK_DAILY_AYAH;
  });

  useEffect(() => {
    if (!isOpen) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const todayKey = formatLocalDateKey(new Date());
    if (dailyAyah.date === todayKey) return;

    let cancelled = false;
    const pickSurah =
      FEATURED_SURAHS[Math.floor(Math.random() * FEATURED_SURAHS.length)];

    fetch(`https://equran.id/api/v2/surat/${pickSurah}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("API error"))))
      .then(
        (json: {
          data?: {
            nomor: number;
            namaLatin: string;
            ayat: {
              nomorAyat: number;
              teksArab: string;
              teksIndonesia: string;
            }[];
          };
        }) => {
          if (cancelled || !json.data?.ayat?.length) return;
          const list = json.data.ayat;
          const picked = list[Math.floor(Math.random() * list.length)];
          const nextAyah: DailyAyah = {
            date: todayKey,
            surahName: json.data.namaLatin,
            surahNumber: json.data.nomor,
            ayahNumber: picked.nomorAyat,
            teksArab: picked.teksArab,
            teksIndonesia: picked.teksIndonesia,
          };
          setDailyAyah(nextAyah);
          try {
            window.localStorage.setItem(
              DAILY_AYAH_KEY,
              JSON.stringify(nextAyah)
            );
          } catch {
            // Abaikan error storage
          }
        }
      )
      .catch(() => {
        // Gunakan fallback ayah jika offline
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, dailyAyah.date]);

  if (!isOpen) return null;

  const timeFormatted = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const hijri = formatHijriDate(now);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode Tenang"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-gradient-to-b from-[#faf8f5] via-teal-50/40 to-stone-100 px-6 py-8 text-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950/50 dark:text-slate-100"
    >
      <div className="flex w-full max-w-2xl items-center justify-between">
        <span className="rounded-full border border-teal-700/20 bg-white/80 px-3.5 py-1 text-xs font-medium text-teal-800 dark:border-teal-400/20 dark:bg-slate-800/80 dark:text-teal-300">
          Mode Tenang • {locationName}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400/40"
        >
          <span>Tutup</span>
        </button>
      </div>

      <div className="my-auto flex w-full max-w-2xl flex-col items-center py-8 text-center">
        <SkyVisual hour={now.getHours()} size="lg" />

        <p className="mt-6 font-mono text-5xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-7xl dark:text-white">
          {timeFormatted}
        </p>

        <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          {formatGregorianDate(now)}
          {hijri ? ` • ${hijri}` : ""}
        </p>

        {nextPrayer && (
          <div className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-teal-700/20 bg-white/80 px-4 py-2 text-sm shadow-xs dark:border-teal-500/20 dark:bg-slate-800/70">
            <span className="text-slate-500 dark:text-slate-400">
              Menuju {nextPrayer.label} ({nextPrayer.time}):
            </span>
            <span className="font-mono font-bold tabular-nums text-teal-700 dark:text-teal-300">
              {formatCountdown(nextPrayer.remainingMs)}
            </span>
          </div>
        )}

        <div className="mt-8 w-full rounded-3xl border border-stone-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/75">
          <p className="text-[11px] font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-400">
            Ayat Harian • QS. {dailyAyah.surahName}: {dailyAyah.ayahNumber}
          </p>
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic mt-4 text-2xl leading-[2.2] text-slate-900 sm:text-3xl dark:text-slate-50"
          >
            {dailyAyah.teksArab}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            &ldquo;{dailyAyah.teksIndonesia}&rdquo;
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        Tekan Esc untuk keluar dari Mode Tenang
      </p>
    </div>
  );
}
