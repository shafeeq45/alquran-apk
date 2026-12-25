"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  showBrowserNotification,
  stopAdhanAudio,
  triggerAlarmSound,
  unlockAudioAndNotifications,
} from "@/lib/alarm";
import {
  ADHAN_MUADZIN_LIST,
  applyTimeOffset,
  fetchPrayerScheduleByCityId,
  fetchPrayerScheduleByCoords,
  formatCountdown,
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
  getAdhanUrlByMuadzinId,
  getClockPartsInTimeZone,
  getIndonesianTimeZone,
  getNextPrayer,
  PRAYER_LABELS,
  searchIndonesianCities,
  type CityOption,
  type PrayerKey,
  type PrayerSchedule,
} from "@/lib/prayerTimes";
import {
  getCachedPrayerSchedule,
  getRawAlarmSettings,
  getRawPrayerLocation,
  getStoredPrayerOffset,
  parseAlarmSettings,
  parsePrayerLocation,
  saveAlarmSettings,
  saveCachedPrayerSchedule,
  savePrayerLocation,
  savePrayerOffset,
  subscribeStorage,
  type AlarmMode,
} from "@/lib/storage";
import CalmModeModal from "./CalmModeModal";
import SkyVisual from "./SkyVisual";

export default function PrayerDashboard() {
  const [now, setNow] = useState<Date | null>(null);
  const [fetchedSchedule, setFetchedSchedule] = useState<PrayerSchedule | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Panels
  const [showCitySearch, setShowCitySearch] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CityOption[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showCalmMode, setShowCalmMode] = useState(false);

  // Permission & Test feedback
  const [permissionInfo, setPermissionInfo] = useState<string | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);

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

  const location = useMemo(
    () => parsePrayerLocation(rawLocation),
    [rawLocation]
  );
  const alarmSettings = useMemo(
    () => parseAlarmSettings(rawAlarm),
    [rawAlarm]
  );

  // Jam digital real-time setiap 1 detik
  useEffect(() => {
    const initTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  // Dengarkan event dari Menu Panel & Bottom Nav untuk membuka Mode Tenang / Pengaturan Alarm
  useEffect(() => {
    const openCalm = () => setShowCalmMode(true);
    const openAlarm = () => {
      setShowSettings(true);
      document
        .getElementById("prayer-dashboard")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener("bilalquran-open-calm", openCalm);
    window.addEventListener("bilalquran-open-alarm", openAlarm);
    return () => {
      window.removeEventListener("bilalquran-open-calm", openCalm);
      window.removeEventListener("bilalquran-open-alarm", openAlarm);
    };
  }, []);

  const todayKey = now ? formatLocalDateKey(now) : "";
  const cachedSchedule = todayKey
    ? getCachedPrayerSchedule(todayKey, location.id)
    : null;
  const schedule = cachedSchedule ?? fetchedSchedule;

  // Muat jadwal sholat dari API jika belum ada di cache harian
  useEffect(() => {
    if (!todayKey || cachedSchedule) return;

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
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
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat jadwal sholat."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    todayKey,
    cachedSchedule,
    location.id,
    location.lat,
    location.lon,
    retryToken,
  ]);

  // Pencarian kota dengan debounce ringan
  useEffect(() => {
    if (!showCitySearch) return;
    const q = cityQuery.trim();
    if (q.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingCity(true);
      try {
        const list = await searchIndonesianCities(q);
        if (!cancelled) setCityResults(list.slice(0, 8));
      } catch {
        if (!cancelled) setCityResults([]);
      } finally {
        if (!cancelled) setSearchingCity(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cityQuery, showCitySearch]);

  const nextPrayer = useMemo(() => {
    if (!now || !schedule) return null;
    return getNextPrayer(now, schedule, offset);
  }, [now, schedule, offset]);

  const handleSelectCity = (city: CityOption) => {
    savePrayerLocation({ id: city.id, name: city.lokasi });
    setFetchedSchedule(null);
    setShowCitySearch(false);
    setCityQuery("");
    setCityResults([]);
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Browser tidak mendukung fitur GPS/Geolokasi.");
      return;
    }
    setGpsLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const result = await fetchPrayerScheduleByCoords(
            latitude,
            longitude,
            new Date()
          );
          const key = formatLocalDateKey(new Date());
          savePrayerLocation(result.location);
          saveCachedPrayerSchedule(key, result.location.id, result.schedule);
          setFetchedSchedule(result.schedule);
          setShowCitySearch(false);
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal mengambil jadwal sholat dari GPS."
          );
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        setError("Izin lokasi GPS ditolak atau tidak tersedia.");
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleTogglePrayer = (key: PrayerKey) => {
    saveAlarmSettings({
      ...alarmSettings,
      enabledPrayers: {
        ...alarmSettings.enabledPrayers,
        [key]: !alarmSettings.enabledPrayers[key],
      },
    });
  };

  const handleModeChange = (mode: AlarmMode) => {
    saveAlarmSettings({ ...alarmSettings, mode });
  };

  const handleMuadzinChange = (muadzinId: string) => {
    saveAlarmSettings({
      ...alarmSettings,
      muadzinId,
      adhanUrl: getAdhanUrlByMuadzinId(muadzinId),
    });
  };

  const handlePreviewAdhan = () => {
    setTestNotice("Memutar pratinjau suara adzan...");
    const url = getAdhanUrlByMuadzinId(alarmSettings.muadzinId);
    triggerAlarmSound("adhan", url, () => {
      setTestNotice("Audio adzan gagal dimuat, beralih ke suara lembut.");
    });
  };

  const handleUnlockPermissions = async () => {
    const res = await unlockAudioAndNotifications();
    const notifLabel =
      res.notificationPermission === "granted"
        ? "Notifikasi aktif"
        : res.notificationPermission === "denied"
        ? "Notifikasi diblokir browser"
        : "Notifikasi belum diizinkan";
    setPermissionInfo(
      `${notifLabel} • ${res.audioUnlocked ? "Audio siap" : "Audio perlu interaksi"}`
    );
  };

  const handleTestAlarm = () => {
    setTestNotice(null);
    showBrowserNotification(
      "Tes Pengingat Sholat",
      `Mode "${alarmSettings.mode}" aktif untuk ${location.name}.`
    );
    triggerAlarmSound(alarmSettings.mode, alarmSettings.adhanUrl, () => {
      setTestNotice("Audio adzan gagal dimuat, beralih ke suara lembut.");
    });
    if (alarmSettings.mode === "notif") {
      setTestNotice("Tes notifikasi tanpa suara telah dikirim.");
    } else if (alarmSettings.mode === "soft") {
      setTestNotice("Memainkan suara lembut (Web Audio API).");
    } else {
      setTestNotice("Memutar audio adzan...");
    }
  };

  const timeZone = useMemo(
    () => getIndonesianTimeZone(location.name, location.lon),
    [location.name, location.lon]
  );

  const clockParts = useMemo(
    () => (now ? getClockPartsInTimeZone(now, timeZone) : null),
    [now, timeZone]
  );

  const timeFormatted = clockParts ? clockParts.formatted : "--:--:--";

  const gregorianText = now ? formatGregorianDate(now) : "";
  const hijriText = now ? formatHijriDate(now) : "";

  return (
    <section
      id="prayer-dashboard"
      aria-label="Dashboard Waktu dan Jadwal Sholat"
      className="mb-5 scroll-mt-20 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs sm:p-5 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
    >
      {/* Baris Atas: Jam + Visual Sky + Lokasi & Countdown */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <SkyVisual hour={clockParts ? clockParts.hour : 12} size="sm" />
          <div className="min-w-0">
            <p className="font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-3xl dark:text-white">
              {timeFormatted}
            </p>
            <p className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
              {gregorianText || "Memuat tanggal..."}
            </p>
            {hijriText && (
              <p className="truncate text-[11px] text-teal-700 dark:text-teal-300">
                {hijriText}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCitySearch((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-teal-400/40"
            >
              <svg
                className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span className="max-w-[160px] truncate">{location.name}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCalmMode(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-700/25 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-950/70 dark:text-teal-300 dark:hover:bg-teal-900/70"
            >
              Mode Tenang
            </button>
          </div>

          {nextPrayer && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Menuju{" "}
                <strong className="text-slate-800 dark:text-slate-100">
                  {nextPrayer.label}
                </strong>{" "}
                ({nextPrayer.time}):
              </span>
              <span className="rounded-md bg-teal-700 px-2 py-0.5 font-mono font-semibold tabular-nums text-white dark:bg-teal-600">
                {formatCountdown(nextPrayer.remainingMs)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Panel Ganti Kota / GPS */}
      {showCitySearch && (
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50/80 p-3 dark:border-slate-700 dark:bg-slate-900/60">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Ketik nama kota/kabupaten (min. 2 huruf)..."
              className="flex-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {gpsLoading ? "Mendeteksi GPS..." : "Gunakan GPS"}
            </button>
          </div>
          {searchingCity && (
            <p className="mt-2 text-xs text-slate-500">Mencari kota...</p>
          )}
          {cityResults.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {cityResults.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCity(c)}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-slate-700 transition hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400"
                >
                  {c.lokasi}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Baris Jadwal Sholat */}
      <div className="mt-4 border-t border-stone-100 pt-4 dark:border-slate-700/70">
        {loading && !schedule ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-xl bg-stone-100 dark:bg-slate-700/50"
              />
            ))}
          </div>
        ) : error && !schedule ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="rounded-md bg-rose-700 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Coba Lagi
            </button>
          </div>
        ) : schedule ? (
          <>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
              {[
                { key: "imsak", label: "Imsak", time: schedule.imsak, isPrayer: false },
                { key: "subuh", label: "Subuh", time: schedule.subuh, isPrayer: true },
                { key: "terbit", label: "Terbit", time: schedule.terbit, isPrayer: false },
                { key: "dzuhur", label: "Dzuhur", time: schedule.dzuhur, isPrayer: true },
                { key: "ashar", label: "Ashar", time: schedule.ashar, isPrayer: true },
                { key: "maghrib", label: "Maghrib", time: schedule.maghrib, isPrayer: true },
                { key: "isya", label: "Isya", time: schedule.isya, isPrayer: true },
              ].map((item) => {
                const isNext =
                  item.isPrayer && nextPrayer?.key === item.key;
                const displayTime = applyTimeOffset(item.time, offset);

                return (
                  <div
                    key={item.key}
                    className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition ${
                      isNext
                        ? "border-teal-600 bg-teal-50 text-teal-900 shadow-xs dark:border-teal-400/60 dark:bg-teal-950/70 dark:text-teal-100"
                        : "border-stone-100 bg-stone-50/70 text-slate-700 dark:border-slate-700/60 dark:bg-slate-900/40 dark:text-slate-300"
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-80">
                      {item.label}
                    </span>
                    <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {displayTime}
                    </span>
                  </div>
                );
              })}
            </div>

            {error && (
              <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                {error}
              </p>
            )}
          </>
        ) : null}

        {/* Footer Jadwal: Info Koreksi & Toggle Pengaturan Alarm */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Standar Kemenag RI
            {offset !== 0
              ? ` • Koreksi ${offset > 0 ? `+${offset}` : offset} menit`
              : ""}
          </span>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline dark:text-teal-300"
          >
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <span>
              {showSettings
                ? "Tutup Pengaturan Alarm & Koreksi"
                : "Pengaturan Alarm & Koreksi Waktu"}
            </span>
          </button>
        </div>
      </div>

      {/* Panel Pengaturan Alarm & Koreksi Waktu */}
      {showSettings && (
        <div className="mt-4 space-y-4 rounded-xl border border-stone-200 bg-stone-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
          {/* Koreksi Menit */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Koreksi Waktu Sholat
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sesuaikan -5 sampai +5 menit dengan masjid sekitar.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => savePrayerOffset(offset - 1)}
                disabled={offset <= -5}
                className="h-7 w-7 rounded-lg border border-stone-200 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                -
              </button>
              <span className="w-14 text-center font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                {offset > 0 ? `+${offset}` : offset} mnt
              </span>
              <button
                type="button"
                onClick={() => savePrayerOffset(offset + 1)}
                disabled={offset >= 5}
                className="h-7 w-7 rounded-lg border border-stone-200 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                +
              </button>
            </div>
          </div>

          {/* Toggle per waktu sholat */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              Aktifkan Pengingat per Waktu Sholat
            </p>
            <div className="flex flex-wrap gap-2">
              {PRAYER_LABELS.map((item) => {
                const active = alarmSettings.enabledPrayers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleTogglePrayer(item.key)}
                    aria-pressed={active}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-teal-600/40 bg-teal-700 text-white dark:border-teal-500/40 dark:bg-teal-600"
                        : "border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pilihan Mode Alarm */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              Mode Alarm
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "notif", title: "Notifikasi Saja" },
                  { id: "soft", title: "Suara Lembut" },
                  { id: "adhan", title: "Audio Adzan" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition ${
                    alarmSettings.mode === m.id
                      ? "border-teal-600 bg-teal-50/70 text-teal-800 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200"
                      : "border-stone-200 bg-white text-slate-700 hover:border-stone-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {m.title}
                </button>
              ))}
            </div>
          </div>

          {/* Pilihan Muadzin (hanya muncul jika mode Audio Adzan aktif, tanpa input URL) */}
          {alarmSettings.mode === "adhan" && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="muadzin-select"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  Pilih Muadzin
                </label>
                <select
                  id="muadzin-select"
                  value={alarmSettings.muadzinId}
                  onChange={(e) => handleMuadzinChange(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {ADHAN_MUADZIN_LIST.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handlePreviewAdhan}
                className="rounded-lg border border-teal-700/30 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
              >
                Pratinjau Suara
              </button>
            </div>
          )}

          {/* Tombol Izin & Tes Alarm */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleUnlockPermissions}
              className="rounded-lg border border-teal-700/30 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
            >
              Aktifkan Notifikasi &amp; Izin Audio
            </button>
            <button
              type="button"
              onClick={handleTestAlarm}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Tes Alarm
            </button>
            <button
              type="button"
              onClick={() => {
                stopAdhanAudio();
                setTestNotice(null);
              }}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Hentikan Suara
            </button>
          </div>

          {permissionInfo && (
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
              Status izin: {permissionInfo}
            </p>
          )}
          {testNotice && (
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {testNotice}
            </p>
          )}

          <p className="rounded-lg bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Catatan: Pada versi web/PWA, pengingat dan alarm otomatis paling
            andal berjalan saat tab atau aplikasi masih terbuka.
          </p>
        </div>
      )}

      {/* Modal Mode Tenang */}
      {showCalmMode && now && (
        <CalmModeModal
          isOpen={showCalmMode}
          onClose={() => setShowCalmMode(false)}
          now={now}
          locationName={location.name}
          nextPrayer={nextPrayer}
        />
      )}
    </section>
  );
}
