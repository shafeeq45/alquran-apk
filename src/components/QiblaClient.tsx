"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  getRawPrayerLocation,
  parsePrayerLocation,
  subscribeStorage,
} from "@/lib/storage";
import MobileBottomNav from "./MobileBottomNav";
import ThemeToggle from "./ThemeToggle";

const KAABA_LAT = 21.4225;
const KAABA_LON = 39.8262;

type SensorType = "Manual" | "Absolut" | "Relatif";

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Great-circle initial bearing dari (lat, lon) ke Ka'bah (21.4225, 39.8262).
 * Untuk Kota Surakarta (-7.55, 110.82) hasilnya ~294.7° (Barat Laut).
 */
function calculateQiblaBearing(lat: number, lon: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dLambda = toRad(KAABA_LON - lon);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return normalizeAngle(toDeg(Math.atan2(y, x)));
}

function calculateDistanceKm(lat: number, lon: number): number {
  const R = 6371;
  const dLat = toRad(KAABA_LAT - lat);
  const dLon = toRad(KAABA_LON - lon);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat)) *
      Math.cos(toRad(KAABA_LAT)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCardinalName(deg: number): string {
  const dirs = [
    "Utara",
    "Timur Laut",
    "Timur",
    "Tenggara",
    "Selatan",
    "Barat Daya",
    "Barat",
    "Barat Laut",
  ];
  return dirs[Math.round(deg / 45) % 8];
}

function getScreenOrientationAngle(): number {
  if (typeof window === "undefined") return 0;
  if (
    window.screen?.orientation &&
    typeof window.screen.orientation.angle === "number"
  ) {
    return window.screen.orientation.angle;
  }
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === "number" ? legacy : 0;
}

/**
 * Smoothing sudut melingkar (menghindari lonjakan 359° -> 0°).
 */
function smoothCircularAngle(prev: number | null, next: number, alpha = 0.25): number {
  if (prev === null) return normalizeAngle(next);
  let delta = normalizeAngle(next - prev);
  if (delta > 180) delta -= 360;
  return normalizeAngle(prev + delta * alpha);
}

export default function QiblaClient() {
  const rawLocation = useSyncExternalStore(
    subscribeStorage,
    getRawPrayerLocation,
    () => null
  );
  const storedLocation = useMemo(
    () => parsePrayerLocation(rawLocation),
    [rawLocation]
  );

  const [coords, setCoords] = useState<{
    lat: number;
    lon: number;
    label: string;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorType, setSensorType] = useState<SensorType>("Manual");
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorNote, setSensorNote] = useState<string | null>(null);

  const smoothHeadingRef = useRef<number | null>(null);
  const hasAbsoluteEventRef = useRef(false);

  const activeLat =
    coords?.lat ??
    (typeof storedLocation.lat === "number" ? storedLocation.lat : -7.55);
  const activeLon =
    coords?.lon ??
    (typeof storedLocation.lon === "number" ? storedLocation.lon : 110.82);
  const activeLabel =
    coords?.label ??
    (typeof storedLocation.lat === "number"
      ? storedLocation.name
      : `${storedLocation.name} (Perkiraan)`);

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(activeLat, activeLon),
    [activeLat, activeLon]
  );
  const distanceKm = useMemo(
    () => Math.round(calculateDistanceKm(activeLat, activeLon)),
    [activeLat, activeLon]
  );

  const handleDetectGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Browser tidak mendukung GPS.");
      return;
    }
    setGpsStatus("Mendeteksi lokasi GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: "Lokasi GPS Saat Ini",
        });
        setGpsStatus("Koordinat GPS berhasil diperbarui.");
      },
      () => {
        setGpsStatus(
          "Izin GPS ditolak. Menggunakan koordinat kota tersimpan/default."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (!sensorActive) return;
    hasAbsoluteEventRef.current = false;
    let rafId: number | null = null;
    let lastCommitMs = 0;
    let pendingHeading: number | null = null;
    let pendingType: SensorType | null = null;

    const flushUpdate = () => {
      rafId = null;
      const nowMs = performance.now();
      if (nowMs - lastCommitMs < 75) {
        rafId = window.requestAnimationFrame(flushUpdate);
        return;
      }
      lastCommitMs = nowMs;
      if (pendingHeading !== null) {
        setHeading(pendingHeading);
      }
      if (pendingType !== null) {
        const nextType = pendingType;
        setSensorType((prev) => (prev === nextType ? prev : nextType));
      }
    };

    const updateHeading = (raw: number, type: SensorType) => {
      const smoothed = smoothCircularAngle(smoothHeadingRef.current, raw, 0.25);
      smoothHeadingRef.current = smoothed;
      pendingHeading = smoothed;
      pendingType = type;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushUpdate);
      }
    };

    const handleAbsolute = (event: DeviceOrientationEvent) => {
      if (event.alpha === null || typeof event.alpha !== "number") return;
      hasAbsoluteEventRef.current = true;
      const screenAngle = getScreenOrientationAngle();
      const raw = normalizeAngle(360 - event.alpha + screenAngle);
      updateHeading(raw, "Absolut");
    };

    const handleStandard = (event: DeviceOrientationEvent) => {
      const ev = event as DeviceOrientationEvent & {
        webkitCompassHeading?: number;
      };

      // Prioritas iOS Safari: webkitCompassHeading sudah searah jarum jam dari Utara
      if (
        typeof ev.webkitCompassHeading === "number" &&
        Number.isFinite(ev.webkitCompassHeading)
      ) {
        updateHeading(normalizeAngle(ev.webkitCompassHeading), "Absolut");
        return;
      }

      // Abaikan event relatif jika event absolut sudah tersedia
      if (hasAbsoluteEventRef.current) return;

      if (event.alpha === null || typeof event.alpha !== "number") return;
      const screenAngle = getScreenOrientationAngle();
      const raw = normalizeAngle(360 - event.alpha + screenAngle);
      updateHeading(raw, event.absolute ? "Absolut" : "Relatif");
    };

    window.addEventListener(
      "deviceorientationabsolute" as keyof WindowEventMap,
      handleAbsolute as EventListener,
      true
    );
    window.addEventListener("deviceorientation", handleStandard, true);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener(
        "deviceorientationabsolute" as keyof WindowEventMap,
        handleAbsolute as EventListener,
        true
      );
      window.removeEventListener("deviceorientation", handleStandard, true);
    };
  }, [sensorActive]);

  const handleEnableCompass = async () => {
    setSensorNote(null);
    if (
      typeof window === "undefined" ||
      !("DeviceOrientationEvent" in window)
    ) {
      setSensorNote(
        "Perangkat tidak memiliki sensor kompas. Gunakan mode arah statis."
      );
      return;
    }

    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };

    if (typeof DevOrient.requestPermission === "function") {
      try {
        const perm = await DevOrient.requestPermission();
        if (perm !== "granted") {
          setSensorNote(
            "Izin sensor kompas ditolak. Menampilkan arah kiblat statis."
          );
          return;
        }
      } catch {
        setSensorNote(
          "Sensor kompas tidak tersedia. Menampilkan arah kiblat statis."
        );
        return;
      }
    }

    smoothHeadingRef.current = null;
    setSensorActive(true);
    setSensorNote(
      "Pegang HP datar & jauh dari logam/magnet. Jika tidak bergerak, gunakan mode statis."
    );
  };

  // Dial (U/T/S/B) berputar sebesar -heading, sementara penanda Ka'bah berada
  // tetap di sudut `qiblaBearing` DI DALAM dial (tidak terhitung dua kali).
  const dialRotation = heading !== null ? -heading : 0;

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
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
            <h1 className="text-base font-bold tracking-tight text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Arah Kiblat
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        <section className="rounded-3xl border border-stone-200/90 bg-white p-5 text-center shadow-xs sm:p-6 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
          <p className="text-xs font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-400">
            {activeLabel}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {activeLat.toFixed(4)}&deg;, {activeLon.toFixed(4)}&deg; &bull;{" "}
            {distanceKm.toLocaleString("id-ID")} km ke Makkah
          </p>

          {/* Visual Kompas Bundar (Satu Transformasi, Anti Double-Rotation) */}
          <div className="relative mx-auto my-6 flex h-64 w-64 items-center justify-center">
            {/* Penanda posisi atas HP (garis tipis tetap di posisi 12) */}
            <div
              aria-hidden="true"
              className="absolute -top-2 left-1/2 h-4 w-0.5 -translate-x-1/2 rounded-full bg-rose-500"
            />

            {/* Dial yang berputar sebesar -heading */}
            <div
              className="relative h-full w-full transition-transform duration-150 ease-out"
              style={{ transform: `rotate(${dialRotation}deg)` }}
            >
              <svg viewBox="0 0 240 240" className="h-full w-full">
                <circle
                  cx="120"
                  cy="120"
                  r="108"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="text-stone-300 sepia:text-[#d8cbb0] dark:text-white/15"
                />
                <circle
                  cx="120"
                  cy="120"
                  r="88"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                  className="text-stone-300 sepia:text-[#d8cbb0] dark:text-white/10"
                />
                <text
                  x="120"
                  y="26"
                  textAnchor="middle"
                  className="fill-rose-500 text-[12px] font-bold"
                >
                  U
                </text>
                <text
                  x="216"
                  y="124"
                  textAnchor="middle"
                  className="fill-slate-400 text-[11px] font-semibold"
                >
                  T
                </text>
                <text
                  x="120"
                  y="222"
                  textAnchor="middle"
                  className="fill-slate-400 text-[11px] font-semibold"
                >
                  S
                </text>
                <text
                  x="24"
                  y="124"
                  textAnchor="middle"
                  className="fill-slate-400 text-[11px] font-semibold"
                >
                  B
                </text>
              </svg>

              {/* Penanda Kiblat tetap di sudut qiblaBearing di dalam dial */}
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                style={{ transform: `rotate(${qiblaBearing}deg)` }}
              >
                <div className="relative flex h-44 w-8 flex-col items-center justify-start">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-400 bg-slate-900 text-[10px] font-bold text-amber-300 shadow-md">
                    🕋
                  </div>
                  <div className="h-16 w-1 rounded-full bg-gradient-to-b from-teal-400 to-teal-600" />
                  <div className="h-3 w-3 rounded-full border-2 border-white bg-teal-600 dark:border-[#181b1e]" />
                </div>
              </div>
            </div>
          </div>

          <p className="font-mono text-3xl font-bold tabular-nums text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            {qiblaBearing.toFixed(1)}&deg;
          </p>
          <p className="mt-1 text-sm font-medium text-teal-700 dark:text-teal-400">
            Arah {getCardinalName(qiblaBearing)} dari Utara Sejati
          </p>

          {/* Indikator Diagnostik Sensor */}
          <div className="mx-auto mt-4 grid max-w-sm grid-cols-3 gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-2.5 text-[11px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
            <div>
              <p className="text-slate-400">Heading</p>
              <p className="font-mono font-bold text-slate-800 dark:text-[#f1f0ea]">
                {heading !== null ? `${heading.toFixed(0)}°` : "--"}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Kiblat</p>
              <p className="font-mono font-bold text-teal-700 dark:text-teal-400">
                {qiblaBearing.toFixed(1)}°
              </p>
            </div>
            <div>
              <p className="text-slate-400">Sensor</p>
              <p
                className={`font-semibold ${
                  sensorType === "Absolut"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : sensorType === "Relatif"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {sensorType}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleDetectGps}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-200"
            >
              Perbarui Lokasi GPS
            </button>

            <button
              type="button"
              onClick={handleEnableCompass}
              className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              {sensorActive
                ? "Kompas Sensor Aktif"
                : "Aktifkan Kompas Sensor"}
            </button>
          </div>

          {gpsStatus && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {gpsStatus}
            </p>
          )}
          {sensorNote && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
              {sensorNote}
            </p>
          )}

          <div className="mt-5 rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3.5 text-left text-xs leading-relaxed text-slate-600 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#4a3e31] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-300">
            <p className="font-semibold text-slate-800 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Panduan &amp; Kalibrasi
            </p>
            <p className="mt-1">
              &bull; Pegang HP secara <strong>datar</strong> dan jauhkan dari
              magnet, casing bermagnet, atau benda logam.
            </p>
            <p className="mt-1">
              &bull; Jika jenis sensor bertanda <strong>Relatif</strong>,
              kompas tidak terkunci ke Utara sejati — arahkan Utara (U) manual
              atau gerakkan HP membentuk <strong>angka 8</strong>.
            </p>
          </div>
        </section>
      </main>

      <MobileBottomNav active="kiblat" />
    </div>
  );
}
