"use client";

import type { CSSProperties } from "react";
import { applyTimeOffset, type PrayerSchedule } from "@/lib/prayerTimes";
import type { SkyPreview } from "@/lib/storage";

export type SkyPhase = "pagi" | "siang" | "sore" | "malam";

interface ParticleConfig {
  x: number; // %
  y: number; // %
  size: number; // px
  opacity: number;
  duration: number; // s
  delay: number; // s
  drift: number; // px
  blur?: number; // px
}

interface StarConfig {
  cx: number;
  cy: number;
  r: number;
  duration: number;
  delay: number;
}

interface BirdConfig {
  top: number; // %
  duration: number; // s
  delay: number; // s
  scale: number;
}

function toMinutes(timeStr: string): number | null {
  const clean = timeStr.slice(0, 5);
  const [hStr, mStr] = clean.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function getSkyPhaseByHour(hour: number): SkyPhase {
  if (hour >= 4 && hour < 10) return "pagi";
  if (hour >= 10 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18.5) return "sore";
  return "malam";
}

export function getSkyPhaseByPrayerTimes(
  hour: number,
  minute: number,
  schedule?: PrayerSchedule | null,
  offsetMinutes = 0
): SkyPhase {
  const nowMin = hour * 60 + minute;
  if (!schedule) return getSkyPhaseByHour(nowMin / 60);

  const subuh = toMinutes(applyTimeOffset(schedule.subuh, offsetMinutes));
  const terbit = toMinutes(applyTimeOffset(schedule.terbit, offsetMinutes));
  const ashar = toMinutes(applyTimeOffset(schedule.ashar, offsetMinutes));
  const isya = toMinutes(applyTimeOffset(schedule.isya, offsetMinutes));

  if (
    subuh === null ||
    terbit === null ||
    ashar === null ||
    isya === null
  ) {
    return getSkyPhaseByHour(nowMin / 60);
  }

  const dawnStart = subuh - 20;
  const morningEnd = terbit + 150;

  if (nowMin >= dawnStart && nowMin < morningEnd) return "pagi";
  if (nowMin >= morningEnd && nowMin < ashar) return "siang";
  if (nowMin >= ashar && nowMin < isya) return "sore";
  return "malam";
}

const SKY_GRADIENTS: Record<SkyPhase, string> = {
  pagi: "from-sky-400/45 via-orange-200/40 to-amber-200/40 dark:from-[#10264a] dark:via-[#3a3050] dark:to-[#4a3522]",
  siang:
    "from-sky-400/50 via-cyan-200/35 to-teal-100/35 dark:from-[#0f3556] dark:via-[#10404a] dark:to-[#111a1d]",
  sore: "from-orange-400/50 via-rose-400/35 to-purple-500/35 dark:from-[#4a2412] dark:via-[#3a1f3a] dark:to-[#1a1226]",
  malam:
    "from-indigo-950/45 via-slate-800/30 to-slate-900/30 dark:from-[#0a1226] dark:via-[#0f1622] dark:to-[#111315]",
};

// 20 partikel embun/debu cahaya keemasan (deterministik, tanpa Math.random)
const MORNING_MOTES: ParticleConfig[] = [
  { x: 6, y: 78, size: 4, opacity: 0.28, duration: 13, delay: 0, drift: 12, blur: 1 },
  { x: 12, y: 62, size: 6, opacity: 0.2, duration: 17, delay: -4, drift: -10, blur: 2 },
  { x: 18, y: 84, size: 3, opacity: 0.34, duration: 12, delay: -2, drift: 16, blur: 0.5 },
  { x: 24, y: 70, size: 5, opacity: 0.24, duration: 15, delay: -7, drift: 14, blur: 1.5 },
  { x: 30, y: 88, size: 4, opacity: 0.3, duration: 14, delay: -1, drift: -12, blur: 1 },
  { x: 36, y: 66, size: 7, opacity: 0.16, duration: 19, delay: -9, drift: 18, blur: 2.5 },
  { x: 42, y: 80, size: 3.5, opacity: 0.32, duration: 12.5, delay: -5, drift: 10, blur: 1 },
  { x: 48, y: 74, size: 5, opacity: 0.22, duration: 16, delay: -3, drift: -14, blur: 1.5 },
  { x: 54, y: 86, size: 4, opacity: 0.36, duration: 13.5, delay: -8, drift: 12, blur: 1 },
  { x: 59, y: 64, size: 6, opacity: 0.18, duration: 18, delay: -6, drift: 15, blur: 2 },
  { x: 65, y: 82, size: 3, opacity: 0.3, duration: 11.5, delay: -11, drift: -10, blur: 0.5 },
  { x: 70, y: 68, size: 5, opacity: 0.26, duration: 15.5, delay: -2.5, drift: 16, blur: 1.5 },
  { x: 76, y: 88, size: 4.5, opacity: 0.24, duration: 14.5, delay: -10, drift: -12, blur: 1 },
  { x: 82, y: 72, size: 6.5, opacity: 0.17, duration: 18.5, delay: -5.5, drift: 12, blur: 2 },
  { x: 88, y: 80, size: 3.5, opacity: 0.34, duration: 13, delay: -1.5, drift: -14, blur: 1 },
  { x: 93, y: 66, size: 5, opacity: 0.22, duration: 16.5, delay: -7.5, drift: 10, blur: 1.5 },
  { x: 15, y: 48, size: 3, opacity: 0.2, duration: 14, delay: -4.5, drift: 12, blur: 1 },
  { x: 45, y: 42, size: 4, opacity: 0.18, duration: 16, delay: -9.5, drift: -10, blur: 1.5 },
  { x: 72, y: 46, size: 3.5, opacity: 0.22, duration: 15, delay: -3.5, drift: 14, blur: 1 },
  { x: 86, y: 52, size: 4.5, opacity: 0.19, duration: 17, delay: -12, drift: -12, blur: 1.5 },
];

// 14 titik kilau cahaya putih hangat ultra-halus untuk siang
const NOON_SHIMMER: ParticleConfig[] = [
  { x: 8, y: 14, size: 3, opacity: 0.22, duration: 7.5, delay: 0, drift: 10, blur: 0.5 },
  { x: 16, y: 28, size: 4, opacity: 0.15, duration: 9, delay: -3, drift: -8, blur: 1 },
  { x: 26, y: 12, size: 2.5, opacity: 0.24, duration: 8, delay: -5, drift: 12, blur: 0.5 },
  { x: 35, y: 34, size: 3.5, opacity: 0.14, duration: 10, delay: -2, drift: 8, blur: 1 },
  { x: 44, y: 18, size: 3, opacity: 0.18, duration: 8.5, delay: -6, drift: -10, blur: 0.5 },
  { x: 56, y: 10, size: 4.5, opacity: 0.12, duration: 11, delay: -1, drift: 12, blur: 1.5 },
  { x: 64, y: 24, size: 3, opacity: 0.2, duration: 7.8, delay: -4, drift: -8, blur: 0.5 },
  { x: 74, y: 16, size: 4, opacity: 0.16, duration: 9.2, delay: -7, drift: 10, blur: 1 },
  { x: 82, y: 30, size: 2.5, opacity: 0.22, duration: 8.2, delay: -2.5, drift: -12, blur: 0.5 },
  { x: 91, y: 18, size: 3.5, opacity: 0.18, duration: 9.8, delay: -5.5, drift: 8, blur: 1 },
  { x: 11, y: 46, size: 3, opacity: 0.12, duration: 10.5, delay: -8, drift: 10, blur: 1 },
  { x: 87, y: 44, size: 3.5, opacity: 0.14, duration: 9.5, delay: -3.5, drift: -10, blur: 1 },
  { x: 70, y: 40, size: 2.5, opacity: 0.18, duration: 8.8, delay: -1.5, drift: 8, blur: 0.5 },
  { x: 22, y: 42, size: 3, opacity: 0.13, duration: 10.2, delay: -6.5, drift: -8, blur: 1 },
];

// 20 partikel debu senja diagonal + 3 siluet burung kecil jauh
const DUSK_DUST: ParticleConfig[] = [
  { x: 4, y: 22, size: 3.5, opacity: 0.3, duration: 14, delay: 0, drift: 26, blur: 1 },
  { x: 10, y: 48, size: 4.5, opacity: 0.22, duration: 18, delay: -5, drift: 30, blur: 1.5 },
  { x: 16, y: 72, size: 3, opacity: 0.34, duration: 13, delay: -2, drift: 22, blur: 0.5 },
  { x: 22, y: 36, size: 5, opacity: 0.2, duration: 19, delay: -9, drift: 28, blur: 2 },
  { x: 28, y: 60, size: 3.5, opacity: 0.28, duration: 15, delay: -4, drift: 24, blur: 1 },
  { x: 34, y: 80, size: 4, opacity: 0.26, duration: 16, delay: -11, drift: 28, blur: 1 },
  { x: 40, y: 28, size: 3, opacity: 0.22, duration: 17, delay: -6, drift: 24, blur: 1 },
  { x: 46, y: 66, size: 5, opacity: 0.24, duration: 18.5, delay: -1, drift: 32, blur: 1.5 },
  { x: 52, y: 44, size: 3.5, opacity: 0.3, duration: 14.5, delay: -7, drift: 26, blur: 1 },
  { x: 58, y: 76, size: 4, opacity: 0.28, duration: 15.5, delay: -3, drift: 24, blur: 1 },
  { x: 64, y: 20, size: 3, opacity: 0.2, duration: 16.5, delay: -10, drift: 22, blur: 1 },
  { x: 70, y: 54, size: 5.5, opacity: 0.18, duration: 20, delay: -8, drift: 30, blur: 2 },
  { x: 76, y: 70, size: 3.5, opacity: 0.34, duration: 13.5, delay: -4.5, drift: 26, blur: 0.5 },
  { x: 82, y: 38, size: 4, opacity: 0.24, duration: 16, delay: -12, drift: 28, blur: 1.5 },
  { x: 88, y: 62, size: 3, opacity: 0.3, duration: 14, delay: -2.5, drift: 24, blur: 1 },
  { x: 94, y: 82, size: 4.5, opacity: 0.22, duration: 17.5, delay: -6.5, drift: 26, blur: 1.5 },
  { x: 14, y: 86, size: 3, opacity: 0.26, duration: 15, delay: -8.5, drift: 22, blur: 1 },
  { x: 48, y: 84, size: 4, opacity: 0.24, duration: 16.5, delay: -5.5, drift: 24, blur: 1 },
  { x: 68, y: 88, size: 3.5, opacity: 0.28, duration: 14.5, delay: -13, drift: 26, blur: 1 },
  { x: 84, y: 24, size: 3, opacity: 0.22, duration: 18, delay: -3.5, drift: 24, blur: 1 },
];

const DUSK_BIRDS: BirdConfig[] = [
  { top: 18, duration: 26, delay: -4, scale: 0.85 },
  { top: 22, duration: 29, delay: -14, scale: 0.65 },
  { top: 15, duration: 31, delay: -22, scale: 0.72 },
];

// 28 bintang berkelip staggered untuk malam
const NIGHT_STARS: StarConfig[] = [
  { cx: 24, cy: 22, r: 1.2, duration: 4.8, delay: 0.2 },
  { cx: 48, cy: 42, r: 0.9, duration: 6.2, delay: 1.1 },
  { cx: 68, cy: 18, r: 1.1, duration: 5.4, delay: 2.3 },
  { cx: 92, cy: 56, r: 0.8, duration: 7.0, delay: 0.7 },
  { cx: 118, cy: 26, r: 1.3, duration: 4.6, delay: 1.9 },
  { cx: 142, cy: 68, r: 0.9, duration: 6.4, delay: 3.1 },
  { cx: 165, cy: 14, r: 1.0, duration: 5.8, delay: 0.4 },
  { cx: 188, cy: 44, r: 1.4, duration: 5.2, delay: 2.6 },
  { cx: 212, cy: 28, r: 0.9, duration: 6.6, delay: 1.4 },
  { cx: 236, cy: 62, r: 1.1, duration: 4.9, delay: 3.5 },
  { cx: 258, cy: 18, r: 1.0, duration: 7.2, delay: 0.9 },
  { cx: 282, cy: 50, r: 0.8, duration: 5.6, delay: 2.1 },
  { cx: 306, cy: 22, r: 1.2, duration: 6.0, delay: 1.6 },
  { cx: 332, cy: 124, r: 0.9, duration: 6.8, delay: 2.9 },
  { cx: 358, cy: 36, r: 1.1, duration: 5.1, delay: 0.6 },
  { cx: 382, cy: 78, r: 1.3, duration: 6.3, delay: 3.3 },
  { cx: 34, cy: 96, r: 0.9, duration: 5.7, delay: 1.2 },
  { cx: 74, cy: 112, r: 1.1, duration: 6.5, delay: 2.4 },
  { cx: 108, cy: 138, r: 0.8, duration: 7.4, delay: 0.5 },
  { cx: 152, cy: 108, r: 1.2, duration: 4.7, delay: 3.0 },
  { cx: 196, cy: 98, r: 0.9, duration: 6.1, delay: 1.8 },
  { cx: 226, cy: 132, r: 1.0, duration: 5.5, delay: 2.7 },
  { cx: 274, cy: 114, r: 1.2, duration: 6.9, delay: 0.8 },
  { cx: 316, cy: 154, r: 0.8, duration: 5.9, delay: 2.0 },
  { cx: 364, cy: 146, r: 1.0, duration: 7.1, delay: 1.3 },
  { cx: 18, cy: 156, r: 1.0, duration: 6.0, delay: 3.4 },
  { cx: 88, cy: 168, r: 0.8, duration: 5.3, delay: 0.3 },
  { cx: 248, cy: 162, r: 1.1, duration: 6.7, delay: 2.2 },
];

// 12 kunang-kunang redup di sekitar dasar kubah & menara
const NIGHT_FIREFLIES: ParticleConfig[] = [
  { x: 14, y: 84, size: 3.5, opacity: 0.45, duration: 8.5, delay: 0, drift: 10, blur: 1 },
  { x: 22, y: 78, size: 3, opacity: 0.38, duration: 10, delay: -3, drift: -8, blur: 1 },
  { x: 30, y: 88, size: 4, opacity: 0.32, duration: 9.2, delay: -5, drift: 12, blur: 1.5 },
  { x: 38, y: 82, size: 2.8, opacity: 0.42, duration: 7.8, delay: -2, drift: -10, blur: 0.8 },
  { x: 46, y: 86, size: 3.5, opacity: 0.36, duration: 11, delay: -6, drift: 8, blur: 1 },
  { x: 54, y: 79, size: 3, opacity: 0.44, duration: 8.8, delay: -1.5, drift: -12, blur: 1 },
  { x: 62, y: 87, size: 3.8, opacity: 0.34, duration: 9.6, delay: -4.5, drift: 10, blur: 1.2 },
  { x: 70, y: 81, size: 3, opacity: 0.4, duration: 8.2, delay: -7, drift: -9, blur: 1 },
  { x: 78, y: 85, size: 3.5, opacity: 0.38, duration: 10.4, delay: -2.5, drift: 11, blur: 1 },
  { x: 86, y: 77, size: 2.8, opacity: 0.44, duration: 9.0, delay: -5.5, drift: -8, blur: 0.8 },
  { x: 92, y: 88, size: 3.5, opacity: 0.32, duration: 10.8, delay: -8, drift: -10, blur: 1.2 },
  { x: 42, y: 74, size: 2.5, opacity: 0.36, duration: 9.4, delay: -3.8, drift: 9, blur: 0.8 },
];

function particleStyle(p: ParticleConfig): CSSProperties {
  return {
    left: `${p.x}%`,
    top: `${p.y}%`,
    width: `${p.size}px`,
    height: `${p.size}px`,
    animationDuration: `${p.duration}s`,
    animationDelay: `${p.delay}s`,
    filter: p.blur ? `blur(${p.blur}px)` : undefined,
    "--p-opacity": p.opacity,
    "--p-drift": `${p.drift}px`,
  } as CSSProperties;
}

interface DynamicSkyBackgroundProps {
  hour: number;
  minute?: number;
  preview?: SkyPreview;
  schedule?: PrayerSchedule | null;
  offsetMinutes?: number;
}

export default function DynamicSkyBackground({
  hour,
  minute = 0,
  preview = "auto",
  schedule = null,
  offsetMinutes = 0,
}: DynamicSkyBackgroundProps) {
  const phase: SkyPhase =
    preview === "auto"
      ? getSkyPhaseByPrayerTimes(hour, minute, schedule, offsetMinutes)
      : preview;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Gradien langit */}
      <div
        className={`absolute inset-0 bg-gradient-to-b transition-colors duration-1000 ${SKY_GRADIENTS[phase]}`}
      />

      {/* === SUBUH / PAGI === */}
      {phase === "pagi" && (
        <>
          {/* Cahaya terbit samar bernapas pelan */}
          <div className="anim-sky-breath absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(ellipse_at_50%_95%,rgba(255,200,130,0.55),rgba(255,170,120,0.18)_45%,transparent_70%)]" />
          {/* Kabut tipis di dasar siluet masjid */}
          <div className="anim-sky-drift absolute bottom-[12%] -left-16 h-20 w-[85%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,245,225,0.34),transparent)] blur-2xl dark:opacity-15" />
          <div className="anim-sky-drift-slow absolute bottom-[4%] -right-12 h-16 w-[78%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,232,195,0.28),transparent)] blur-2xl dark:opacity-10" />
          {/* 20 partikel embun/debu cahaya keemasan */}
          <div className="absolute inset-0">
            {MORNING_MOTES.map((p, idx) => (
              <span
                key={`m-${idx}`}
                style={particleStyle(p)}
                className="anim-mote-rise absolute rounded-full bg-amber-200/90 opacity-0 dark:bg-amber-300/80"
              />
            ))}
          </div>
        </>
      )}

      {/* === SIANG === */}
      {phase === "siang" && (
        <>
          {/* Pendar matahari lembut di sudut kanan atas */}
          <div className="anim-sky-breath absolute -top-20 right-[-5rem] h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.72),rgba(255,247,210,0.28)_42%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(255,244,200,0.22),transparent_70%)]" />
          {/* 3 berkas cahaya matahari miring (soft god rays) */}
          <div className="anim-god-ray absolute -top-24 right-[10%] h-[75vh] w-24 bg-[linear-gradient(180deg,rgba(255,255,240,0.28),rgba(255,250,220,0.08)_55%,transparent)] blur-xl dark:opacity-35" />
          <div
            style={{ animationDelay: "-5s", animationDuration: "18s" }}
            className="anim-god-ray absolute -top-20 right-[24%] h-[68vh] w-16 bg-[linear-gradient(180deg,rgba(255,255,240,0.22),rgba(255,250,220,0.05)_55%,transparent)] blur-2xl dark:opacity-25"
          />
          <div
            style={{ animationDelay: "-9s", animationDuration: "21s" }}
            className="anim-god-ray absolute -top-28 right-[2%] h-[62vh] w-14 bg-[linear-gradient(180deg,rgba(255,255,240,0.18),transparent_65%)] blur-xl dark:opacity-20"
          />
          {/* 3 lapisan awan/kabut atmosfer tipis (parallax lambat) */}
          <div className="anim-cloud-1 absolute top-[11%] -left-16 h-24 w-[78%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.42),rgba(255,255,255,0.18),transparent)] blur-2xl dark:opacity-15" />
          <div className="anim-cloud-2 absolute top-[24%] -right-12 h-20 w-[70%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.34),transparent)] blur-2xl dark:opacity-10" />
          <div className="anim-cloud-3 absolute top-[39%] left-[6%] h-16 w-[82%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.24),transparent)] blur-3xl dark:opacity-10" />
          {/* 14 titik kilau cahaya putih hangat ultra-halus */}
          <div className="absolute inset-0">
            {NOON_SHIMMER.map((p, idx) => (
              <span
                key={`n-${idx}`}
                style={particleStyle(p)}
                className="anim-sun-shimmer absolute rounded-full bg-amber-50/90 opacity-10"
              />
            ))}
          </div>
        </>
      )}

      {/* === SORE / MAGHRIB === */}
      {phase === "sore" && (
        <>
          {/* Pendar cahaya terbenam hangat di balik kubah */}
          <div className="anim-sky-breath absolute inset-x-0 bottom-10 h-3/4 bg-[radial-gradient(ellipse_at_72%_88%,rgba(255,150,70,0.6),rgba(240,100,100,0.2)_40%,transparent_68%)]" />
          {/* 20 partikel debu senja diagonal */}
          <div className="absolute inset-0">
            {DUSK_DUST.map((p, idx) => (
              <span
                key={`d-${idx}`}
                style={particleStyle(p)}
                className="anim-dusk-drift absolute rounded-full bg-amber-300/85 opacity-0"
              />
            ))}
          </div>
          {/* 3 siluet burung kecil sangat samar melintas lambat jauh di atas menara */}
          {DUSK_BIRDS.map((b, idx) => (
            <svg
              key={`b-${idx}`}
              viewBox="0 0 24 10"
              style={{
                top: `${b.top}%`,
                animationDuration: `${b.duration}s`,
                animationDelay: `${b.delay}s`,
                width: `${20 * b.scale}px`,
              }}
              className="anim-bird-flight absolute left-0 text-slate-900/40 dark:text-amber-100/35"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M2 7c3-4 6-4 10 0 4-4 7-4 10 0" />
            </svg>
          ))}
        </>
      )}

      {/* === MALAM === */}
      {phase === "malam" && (
        <>
          {/* Pendar halo lembut bulan sabit */}
          <div className="anim-sky-breath absolute top-6 right-[14%] h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(254,243,199,0.24),transparent_70%)]" />
          {/* Bintang jatuh tipis sesekali (siklus ~15 detik) */}
          <div className="anim-shooting-star absolute top-[14%] right-[22%] h-[1.5px] w-20 rounded-full bg-gradient-to-l from-amber-100/85 via-white/40 to-transparent opacity-0" />
          {/* Bulan sabit & 28 bintang berkelip staggered */}
          <svg
            viewBox="0 0 400 260"
            preserveAspectRatio="xMidYMin slice"
            className="absolute inset-x-0 top-0 h-80 w-full opacity-80"
          >
            <path
              d="M312 46a26 26 0 1 0 28 38 21 21 0 1 1-28-38Z"
              fill="#FEF3C7"
              opacity="0.92"
            />
            {NIGHT_STARS.map((s, idx) => (
              <circle
                key={`s-${idx}`}
                cx={s.cx}
                cy={s.cy}
                r={s.r}
                fill={idx % 3 === 0 ? "#FDE68A" : "#F1F0EA"}
                style={{
                  animationDuration: `${s.duration}s`,
                  animationDelay: `${s.delay}s`,
                }}
                className="anim-star-twinkle"
              />
            ))}
          </svg>
          {/* 12 kunang-kunang redup di sekitar dasar kubah & menara */}
          <div className="absolute inset-0">
            {NIGHT_FIREFLIES.map((p, idx) => (
              <span
                key={`f-${idx}`}
                style={particleStyle(p)}
                className="anim-firefly absolute rounded-full bg-amber-200/90 opacity-15"
              />
            ))}
          </div>
        </>
      )}

      {/* Siluet Hagia Sophia berlapis */}
      <svg
        viewBox="0 0 1200 380"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-64 w-full text-slate-900/[0.2] sm:h-80 dark:text-white/[0.12] sepia:text-amber-950/[0.2]"
        fill="currentColor"
      >
        <defs>
          {/* Menara Ottoman ramping dengan balkon sherefe */}
          <path
            id="bq-minaret"
            d="M-10 380V334H10V380ZM-5.5 334V176H5.5V334ZM-14 166H14V176H-14ZM-11 156H11V166H-11ZM-4.5 156V104H4.5V156ZM-7 104L0 60L7 104ZM-0.9 60V44H0.9V60Z"
          />
          <mask id="bq-windows">
            <rect x="0" y="0" width="1200" height="380" fill="#fff" />
            {/* Jendela lengkung drum kubah utama */}
            {Array.from({ length: 11 }).map((_, i) => (
              <path
                key={`d${i}`}
                d={`M${492 + i * 21} 246v-20a4.5 4.5 0 0 1 9 0v20z`}
                fill="#000"
              />
            ))}
            {/* Jendela dinding tengah (dua baris) */}
            {Array.from({ length: 12 }).map((_, i) => (
              <path
                key={`w${i}`}
                d={`M${402 + i * 33} 318v-28a6.5 6.5 0 0 1 13 0v28z`}
                fill="#000"
              />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <path
                key={`u${i}`}
                d={`M${424 + i * 35} 274v-16a5 5 0 0 1 10 0v16z`}
                fill="#000"
              />
            ))}
          </mask>
        </defs>

        {/* Lapis belakang: menara jauh & sayap */}
        <g opacity="0.55">
          <use href="#bq-minaret" x="92" y="20" />
          <use href="#bq-minaret" x="1108" y="20" />
          <rect x="60" y="330" width="1080" height="50" />
        </g>

        {/* Lapis tengah: 4 menara */}
        <g opacity="0.85">
          <use href="#bq-minaret" x="212" />
          <use href="#bq-minaret" x="988" />
          <use href="#bq-minaret" x="152" y="14" />
          <use href="#bq-minaret" x="1048" y="14" />
        </g>

        {/* Lapis depan: badan bangunan dengan jendela */}
        <g mask="url(#bq-windows)">
          {/* Kubah utama besar */}
          <path d="M470 248A130 100 0 0 1 730 248Z" />
          <rect x="470" y="246" width="260" height="30" />
          <path d="M598 148h4v14h-4zM600 130a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z" />

          {/* Semi-kubah bertingkat kiri */}
          <path d="M372 282A80 64 0 0 1 532 282Z" />
          <path d="M296 300A52 40 0 0 1 400 300Z" />
          <path d="M252 318A34 26 0 0 1 320 318Z" />
          {/* Semi-kubah bertingkat kanan */}
          <path d="M668 282A80 64 0 0 1 828 282Z" />
          <path d="M800 300A52 40 0 0 1 904 300Z" />
          <path d="M880 318A34 26 0 0 1 948 318Z" />

          {/* Badan dinding & penopang */}
          <rect x="240" y="316" width="720" height="64" />
          <rect x="360" y="268" width="480" height="60" />
          <rect x="392" y="250" width="416" height="24" />
          {[262, 330, 392, 808, 870, 938].map((x) => (
            <path key={x} d={`M${x - 7} 380V312L${x} 304L${x + 7} 312V380Z`} />
          ))}
        </g>

        {/* Garis tanah */}
        <rect x="0" y="366" width="1200" height="14" />
      </svg>
    </div>
  );
}
