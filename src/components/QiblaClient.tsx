"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  getRawPrayerLocation,
  parsePrayerLocation,
  subscribeStorage,
} from "@/lib/storage";
import MobileBottomNav from "./MobileBottomNav";
import ThemeToggle from "./ThemeToggle";

const KAABA_LAT = 21.4225;
const KAABA_LON = 39.8262;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function calculateQiblaBearing(lat: number, lon: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dLambda = toRad(KAABA_LON - lon);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (toDeg(theta) + 360) % 360;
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
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorNote, setSensorNote] = useState<string | null>(null);

  const activeLat =
    coords?.lat ??
    (typeof storedLocation.lat === "number" ? storedLocation.lat : -7.5755);
  const activeLon =
    coords?.lon ??
    (typeof storedLocation.lon === "number" ? storedLocation.lon : 110.8243);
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

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const ev = event as DeviceOrientationEvent & {
        webkitCompassHeading?: number;
      };
      if (typeof ev.webkitCompassHeading === "number") {
        setHeading(ev.webkitCompassHeading);
      } else if (typeof event.alpha === "number") {
        setHeading((360 - event.alpha) % 360);
      }
    };

    window.addEventListener("deviceorientation", handleOrientation, true);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, [sensorActive]);

  const handleEnableCompass = async () => {
    setSensorNote(null);
    if (
      typeof window === "undefined" ||
      !("DeviceOrientationEvent" in window)
    ) {
      setSensorNote(
        "Perangkat tidak memiliki sensor kompas. Gunakan mode arah statis di bawah."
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

    setSensorActive(true);
    setSensorNote(
      "Sensor aktif. Jika jarum tidak bergerak (misal di laptop), gunakan mode statis."
    );
  };

  // Rotasi kompas relatif terhadap arah utara perangkat jika sensor aktif
  const dialRotation = heading !== null ? -heading : 0;
  const qiblaPointerRotation =
    heading !== null ? qiblaBearing - heading : qiblaBearing;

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

          {/* Visual Kompas Bundar */}
          <div className="relative mx-auto my-6 flex h-64 w-64 items-center justify-center">
            <svg
              viewBox="0 0 240 240"
              className="h-full w-full transition-transform duration-200"
              style={{ transform: `rotate(${dialRotation}deg)` }}
            >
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
              {/* Mata Angin */}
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

            {/* Jarum Arah Kiblat */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center transition-transform duration-200"
              style={{ transform: `rotate(${qiblaPointerRotation}deg)` }}
            >
              <div className="relative flex h-44 w-8 flex-col items-center justify-start">
                {/* Ikon Ka'bah kecil di ujung jarum */}
                <div className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-400 bg-slate-900 text-[10px] font-bold text-amber-300 shadow-md">
                  🕋
                </div>
                <div className="h-16 w-1 rounded-full bg-gradient-to-b from-teal-400 to-teal-600" />
                <div className="h-3 w-3 rounded-full border-2 border-white bg-teal-600 dark:border-[#181b1e]" />
              </div>
            </div>
          </div>

          <p className="font-mono text-3xl font-bold tabular-nums text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            {qiblaBearing.toFixed(1)}&deg;
          </p>
          <p className="mt-1 text-sm font-medium text-teal-700 dark:text-teal-400">
            Arah {getCardinalName(qiblaBearing)} dari Utara Sejati
          </p>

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
              &bull; Jika kompas sensor aktif, gerakkan HP membentuk{" "}
              <strong>angka 8</strong> beberapa kali untuk kalibrasi
              magnetometer.
            </p>
            <p className="mt-1">
              &bull; Pada mode statis (laptop atau tanpa sensor), hadapkan arah
              Utara (U) ke utara sebenarnya, lalu ikuti sudut{" "}
              <strong>{qiblaBearing.toFixed(1)}&deg;</strong> ({getCardinalName(qiblaBearing)}).
            </p>
          </div>
        </section>
      </main>

      <MobileBottomNav active="kiblat" />
    </div>
  );
}
