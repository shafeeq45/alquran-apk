"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  showBrowserNotification,
  stopAdhanAudio,
  triggerAlarmSound,
} from "@/lib/alarm";
import {
  applyTimeOffset,
  fetchPrayerScheduleByCityId,
  fetchPrayerScheduleByCoords,
  formatLocalDateKey,
  PRAYER_LABELS,
  type PrayerKey,
  type PrayerSchedule,
} from "@/lib/prayerTimes";
import {
  getCachedPrayerSchedule,
  getLastFiredAlarmKey,
  getRawAlarmSettings,
  getRawPrayerLocation,
  getStoredPrayerOffset,
  parseAlarmSettings,
  parsePrayerLocation,
  saveCachedPrayerSchedule,
  saveLastFiredAlarmKey,
  subscribeStorage,
} from "@/lib/storage";

interface ActiveToast {
  prayerLabel: string;
  time: string;
  lokasi: string;
  fallbackUsed: boolean;
}

export default function PrayerAlarmProvider() {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [todayKey, setTodayKey] = useState<string>("");
  const [fetchedSchedule, setFetchedSchedule] = useState<PrayerSchedule | null>(
    null
  );

  const rawLocation = useSyncExternalStore(
    subscribeStorage,
    getRawPrayerLocation,
    () => null
  );
  const rawAlarm = useSyncExternalStore(
    subscribeStorage,
    getRawAlarmSettings,
    () => null
  );
  const offset = useSyncExternalStore(
    subscribeStorage,
    getStoredPrayerOffset,
    () => 0
  );

  const location = useMemo(() => parsePrayerLocation(rawLocation), [rawLocation]);
  const alarmSettings = useMemo(() => parseAlarmSettings(rawAlarm), [rawAlarm]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTodayKey(formatLocalDateKey(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const cachedSchedule = useMemo(
    () => (todayKey ? getCachedPrayerSchedule(todayKey, location.id) : null),
    [todayKey, location.id]
  );
  const schedule = cachedSchedule ?? fetchedSchedule;

  // Sinkronkan jadwal hari ini dari API jika belum ada di cache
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
        // Biarkan gagal diam-diam; dashboard utama menampilkan pesan error jika perlu
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [cachedSchedule, todayKey, location.id, location.lat, location.lon]);

  // Loop pengecekan waktu sholat ringan (setiap 15 detik) selama tab terbuka
  useEffect(() => {
    if (!schedule) return;

    const checkAlarm = () => {
      const now = new Date();
      const dateKey = formatLocalDateKey(now);
      const currentHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;

      for (const item of PRAYER_LABELS) {
        const key: PrayerKey = item.key;
        if (!alarmSettings.enabledPrayers[key]) continue;

        const targetTime = applyTimeOffset(schedule[key], offset);
        if (targetTime !== currentHHMM) continue;

        const fireKey = `${dateKey}:${key}:${targetTime}`;
        if (getLastFiredAlarmKey() === fireKey) continue;

        saveLastFiredAlarmKey(fireKey);

        showBrowserNotification(
          `Waktu ${item.label} telah tiba`,
          `${targetTime} • ${schedule.lokasi}`
        );

        setToast({
          prayerLabel: item.label,
          time: targetTime,
          lokasi: schedule.lokasi,
          fallbackUsed: false,
        });

        triggerAlarmSound(alarmSettings.mode, alarmSettings.adhanUrl, () => {
          setToast((prev) =>
            prev ? { ...prev, fallbackUsed: true } : prev
          );
        });
      }
    };

    const initialTimer = window.setTimeout(checkAlarm, 0);
    const interval = window.setInterval(checkAlarm, 15000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [schedule, alarmSettings, offset]);

  const handleDismissToast = () => {
    stopAdhanAudio();
    setToast(null);
  };

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 left-4 z-50 mx-auto max-w-sm rounded-2xl border border-teal-600/30 bg-white p-4 shadow-xl dark:border-teal-400/30 dark:bg-slate-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase dark:text-teal-300">
            Pengingat Sholat
          </p>
          <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            Waktu {toast.prayerLabel} • {toast.time}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {toast.lokasi}
          </p>
          {toast.fallbackUsed && (
            <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
              Audio adzan gagal dimuat, beralih ke suara lembut.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDismissToast}
          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
