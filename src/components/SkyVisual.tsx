"use client";

type DayPhase = "pagi" | "siang" | "sore" | "malam";

interface SkyVisualProps {
  hour: number;
  size?: "sm" | "lg";
}

export function getDayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 10) return "pagi";
  if (hour >= 10 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18) return "sore";
  return "malam";
}

const PHASE_STYLES: Record<
  DayPhase,
  { label: string; gradient: string; accent: string }
> = {
  pagi: {
    label: "Pagi",
    gradient: "from-amber-200 via-rose-200 to-sky-300",
    accent: "text-amber-900",
  },
  siang: {
    label: "Siang",
    gradient: "from-sky-400 via-cyan-300 to-teal-200",
    accent: "text-sky-950",
  },
  sore: {
    label: "Sore",
    gradient: "from-indigo-500 via-rose-400 to-amber-300",
    accent: "text-white",
  },
  malam: {
    label: "Malam",
    gradient: "from-slate-950 via-indigo-950 to-slate-800",
    accent: "text-slate-100",
  },
};

export default function SkyVisual({ hour, size = "sm" }: SkyVisualProps) {
  const phase = getDayPhase(hour);
  const style = PHASE_STYLES[phase];
  const dims = size === "lg" ? "h-28 w-44 rounded-3xl" : "h-20 w-28 rounded-2xl";

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-gradient-to-b ${style.gradient} ${dims} shadow-inner ring-1 ring-black/5 dark:ring-white/10`}
      aria-label={`Visual waktu ${style.label}`}
    >
      <svg
        viewBox="0 0 120 80"
        className="h-full w-full"
        aria-hidden="true"
      >
        {phase === "malam" ? (
          <>
            {/* Bintang */}
            <circle cx="20" cy="18" r="1.3" fill="#FDE68A" opacity="0.9" />
            <circle cx="42" cy="12" r="1" fill="#FFFFFF" opacity="0.75" />
            <circle cx="96" cy="20" r="1.4" fill="#FDE68A" opacity="0.85" />
            <circle cx="82" cy="36" r="1" fill="#FFFFFF" opacity="0.65" />
            <circle cx="28" cy="40" r="1.1" fill="#FFFFFF" opacity="0.6" />
            {/* Bulan sabit */}
            <path
              d="M68 18a14 14 0 1 0 15 20 11 11 0 1 1-15-20Z"
              fill="#FEF3C7"
            />
          </>
        ) : (
          <>
            {/* Matahari */}
            <circle
              cx={phase === "pagi" ? 34 : phase === "siang" ? 60 : 84}
              cy={phase === "siang" ? 26 : 38}
              r={phase === "siang" ? 13 : 12}
              fill={phase === "sore" ? "#FDE047" : "#FEF08A"}
              opacity="0.95"
            />
            <circle
              cx={phase === "pagi" ? 34 : phase === "siang" ? 60 : 84}
              cy={phase === "siang" ? 26 : 38}
              r={phase === "siang" ? 19 : 17}
              fill="#FEF9C3"
              opacity="0.3"
            />
            {/* Awan lembut */}
            <path
              d="M18 56h34a7 7 0 0 0 0-14 9 9 0 0 0-17-2 7 7 0 0 0-17 16Z"
              fill="#FFFFFF"
              opacity="0.65"
            />
            <path
              d="M66 62h32a6 6 0 0 0 0-12 8 8 0 0 0-15-2 6 6 0 0 0-17 14Z"
              fill="#FFFFFF"
              opacity="0.5"
            />
          </>
        )}

        {/* Siluet bukit tenang di bagian bawah */}
        <path
          d="M0 70 Q32 56 64 66 T120 64 L120 80 L0 80 Z"
          fill={phase === "malam" ? "#0F172A" : "#0F766E"}
          opacity={phase === "malam" ? "0.7" : "0.28"}
        />
      </svg>

      <span
        className={`absolute bottom-1.5 left-2.5 text-[10px] font-semibold tracking-wide uppercase ${style.accent}`}
      >
        {style.label}
      </span>
    </div>
  );
}
