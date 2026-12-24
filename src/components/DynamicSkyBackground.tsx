"use client";

type SkyPhase = "subuh" | "siang" | "sore" | "malam";

export function getSkyPhaseByHour(hour: number): SkyPhase {
  if (hour >= 4 && hour < 10) return "subuh";
  if (hour >= 10 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18.5) return "sore";
  return "malam";
}

const SKY_GRADIENTS: Record<SkyPhase, string> = {
  subuh:
    "from-sky-900/35 via-teal-800/20 to-amber-300/25 dark:from-[#0e2038] dark:via-[#122638] dark:to-[#2b2218]",
  siang:
    "from-sky-500/25 via-emerald-500/15 to-teal-200/20 dark:from-[#0f2430] dark:via-[#112423] dark:to-[#111315]",
  sore:
    "from-orange-500/30 via-rose-500/20 to-purple-800/25 dark:from-[#2b1812] dark:via-[#241626] dark:to-[#111315]",
  malam:
    "from-slate-900/25 via-indigo-950/20 to-slate-950/25 dark:from-[#0b1220] dark:via-[#10151d] dark:to-[#111315]",
};

export default function DynamicSkyBackground({ hour }: { hour: number }) {
  const phase = getSkyPhaseByHour(hour);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Dynamic Time-of-Day Gradient Layer */}
      <div
        className={`absolute inset-0 bg-gradient-to-b transition-colors duration-1000 ${SKY_GRADIENTS[phase]}`}
      />

      {/* Subtle Stars at Night */}
      {phase === "malam" && (
        <svg
          viewBox="0 0 400 240"
          preserveAspectRatio="xMidYMin slice"
          className="absolute inset-x-0 top-0 h-64 w-full opacity-40"
        >
          <circle cx="48" cy="36" r="1.2" fill="#FDE68A" />
          <circle cx="118" cy="24" r="1" fill="#F1F0EA" />
          <circle cx="210" cy="48" r="1.3" fill="#FDE68A" />
          <circle cx="285" cy="22" r="1" fill="#F1F0EA" />
          <circle cx="348" cy="52" r="1.2" fill="#FDE68A" />
          <circle cx="84" cy="78" r="0.9" fill="#F1F0EA" />
          <circle cx="312" cy="84" r="0.9" fill="#F1F0EA" />
        </svg>
      )}

      {/* Minimalist Mosque Silhouette SVG */}
      <svg
        viewBox="0 0 1200 320"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-56 w-full text-teal-950/[0.08] blur-[1px] sm:h-72 dark:text-teal-200/[0.05] sepia:text-amber-950/[0.08]"
        fill="currentColor"
      >
        {/* Left Minaret */}
        <path d="M180 320V145h18V115l-9-22-9 22v30h18M174 145h30v6h-30z" />
        {/* Side Small Dome */}
        <path d="M290 320v-75c0-32 32-55 56-55s56 23 56 55v75H290z" />
        {/* Main Central Dome */}
        <path d="M480 320V175c0-58 55-102 120-102s120 44 120 102v145H480z" />
        <path d="M597 48h6v27h-6z" />
        <circle cx="600" cy="44" r="5" />
        {/* Right Small Dome */}
        <path d="M798 320v-75c0-32 32-55 56-55s56 23 56 55v75H798z" />
        {/* Right Minaret */}
        <path d="M1002 320V145h18V115l-9-22-9 22v30h18M996 145h30v6h-30z" />
        {/* Base Horizon */}
        <rect x="0" y="285" width="1200" height="35" />
      </svg>
    </div>
  );
}
