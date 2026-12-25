"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatCountdown,
  formatGregorianDate,
  formatHijriDate,
  getClockPartsInTimeZone,
  getNextPrayer,
  type NextPrayerInfo,
  type PrayerSchedule,
} from "@/lib/prayerTimes";

interface LiveClockBlockProps {
  locationName: string;
  timeZone: string;
  schedule: PrayerSchedule | null;
  offsetMinutes: number;
  hairlineClass: string;
  starClass: string;
  onMinuteTick?: (hour: number, minute: number) => void;
  onNextPrayerChange?: (next: NextPrayerInfo | null) => void;
}

/**
 * Komponen terisolasi agar interval 1 detik HANYA me-render ulang
 * angka jam & countdown tanpa memicu re-render seluruh halaman beranda.
 */
export default function LiveClockBlock({
  locationName,
  timeZone,
  schedule,
  offsetMinutes,
  hairlineClass,
  starClass,
  onMinuteTick,
  onNextPrayerChange,
}: LiveClockBlockProps) {
  const [now, setNow] = useState<Date | null>(null);
  const lastMinuteKeyRef = useRef<string>("");

  useEffect(() => {
    const tick = () => {
      const current = new Date();
      setNow(current);
      if (onMinuteTick) {
        const parts = getClockPartsInTimeZone(current, timeZone);
        const key = `${parts.hour}:${parts.minute}`;
        if (lastMinuteKeyRef.current !== key) {
          lastMinuteKeyRef.current = key;
          onMinuteTick(parts.hour, parts.minute);
        }
      }
    };
    const initTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [timeZone, onMinuteTick]);

  const clockParts = useMemo(
    () => (now ? getClockPartsInTimeZone(now, timeZone) : null),
    [now, timeZone]
  );

  const nextPrayer = useMemo(() => {
    if (!now || !schedule) return null;
    return getNextPrayer(now, schedule, offsetMinutes);
  }, [now, schedule, offsetMinutes]);

  const lastReportedPrayerKey = useRef<string>("");
  useEffect(() => {
    if (!onNextPrayerChange) return;
    const key = nextPrayer
      ? `${nextPrayer.key}:${nextPrayer.time}:${nextPrayer.isTomorrow}`
      : "";
    if (lastReportedPrayerKey.current !== key) {
      lastReportedPrayerKey.current = key;
      onNextPrayerChange(nextPrayer);
    }
  }, [nextPrayer, onNextPrayerChange]);

  return (
    <>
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
        <span>{locationName}</span>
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
        <span className={`h-px flex-1 bg-gradient-to-r ${hairlineClass}`} />
        <span className={`text-[9px] leading-none ${starClass}`}>✦</span>
        <span className={`h-px flex-1 bg-gradient-to-l ${hairlineClass}`} />
      </div>

      <Link
        href="/jadwal-sholat"
        className="hero-text mt-2 flex flex-col items-center transition hover:opacity-80"
      >
        {nextPrayer ? (
          <>
            <span className="text-[11px] font-medium text-slate-700 sepia:text-[#3b2f24] dark:text-slate-200">
              Menuju <strong>{nextPrayer.label}</strong> ({nextPrayer.time})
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
    </>
  );
}
