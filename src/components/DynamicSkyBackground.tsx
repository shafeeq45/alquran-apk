"use client";

import type { SkyPreview } from "@/lib/storage";

export type SkyPhase = "pagi" | "siang" | "sore" | "malam";

export function getSkyPhaseByHour(hour: number): SkyPhase {
  if (hour >= 4 && hour < 10) return "pagi";
  if (hour >= 10 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18.5) return "sore";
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

interface DynamicSkyBackgroundProps {
  hour: number;
  preview?: SkyPreview;
}

export default function DynamicSkyBackground({
  hour,
  preview = "auto",
}: DynamicSkyBackgroundProps) {
  const phase: SkyPhase = preview === "auto" ? getSkyPhaseByHour(hour) : preview;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Gradien langit */}
      <div
        className={`absolute inset-0 bg-gradient-to-b transition-colors duration-1000 ${SKY_GRADIENTS[phase]}`}
      />

      {/* Cahaya terbit samar + kabut melayang (pagi) */}
      {phase === "pagi" && (
        <>
          <div className="anim-sky-breath absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(ellipse_at_50%_95%,rgba(255,200,130,0.55),rgba(255,170,120,0.18)_45%,transparent_70%)]" />
          <div className="anim-sky-drift absolute bottom-[18%] -left-16 h-20 w-[85%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,245,225,0.34),transparent)] blur-2xl dark:opacity-15" />
        </>
      )}

      {/* Pendar cahaya + sapuan kabut atmosfer bergerak (siang) */}
      {phase === "siang" && (
        <>
          <div className="anim-sky-breath absolute -top-20 right-[-5rem] h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.72),rgba(255,247,210,0.28)_42%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(255,244,200,0.22),transparent_70%)]" />
          <div className="anim-sky-drift absolute top-[12%] -left-16 h-24 w-[78%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.42),rgba(255,255,255,0.18),transparent)] blur-2xl dark:opacity-15" />
          <div className="anim-sky-drift-slow absolute top-[24%] -right-12 h-20 w-[70%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.34),transparent)] blur-2xl dark:opacity-10" />
          <div className="anim-sky-drift absolute top-[38%] left-[8%] h-16 w-[80%] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.24),transparent)] blur-3xl dark:opacity-10" />
        </>
      )}

      {/* Matahari rendah bernapas lembut (sore) */}
      {phase === "sore" && (
        <div className="anim-sky-breath absolute inset-x-0 bottom-10 h-3/4 bg-[radial-gradient(ellipse_at_72%_88%,rgba(255,150,70,0.6),rgba(240,100,100,0.2)_40%,transparent_68%)]" />
      )}

      {/* Bulan sabit berpendar & bintang berkelip lembut (malam) */}
      {phase === "malam" && (
        <>
          <div className="anim-sky-breath absolute top-6 right-[14%] h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(254,243,199,0.22),transparent_70%)]" />
          <svg
            viewBox="0 0 400 260"
            preserveAspectRatio="xMidYMin slice"
            className="absolute inset-x-0 top-0 h-72 w-full opacity-75"
          >
            <path
              d="M312 46a26 26 0 1 0 28 38 21 21 0 1 1-28-38Z"
              fill="#FEF3C7"
              opacity="0.9"
            />
            <circle className="anim-star-1" cx="48" cy="36" r="1.2" fill="#FDE68A" />
            <circle className="anim-star-2" cx="118" cy="24" r="1" fill="#F1F0EA" />
            <circle className="anim-star-3" cx="205" cy="52" r="1.3" fill="#FDE68A" />
            <circle className="anim-star-1" cx="262" cy="22" r="1" fill="#F1F0EA" />
            <circle className="anim-star-2" cx="372" cy="120" r="1.1" fill="#FDE68A" />
            <circle className="anim-star-3" cx="84" cy="88" r="0.9" fill="#F1F0EA" />
            <circle className="anim-star-1" cx="160" cy="116" r="0.9" fill="#F1F0EA" />
            <circle className="anim-star-2" cx="30" cy="150" r="1" fill="#FDE68A" />
          </svg>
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
