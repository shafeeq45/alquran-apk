"use client";

import { ARABIC_FONT_SIZES, saveArabicSize } from "@/lib/storage";

interface ArabicFontSizeControlProps {
  value: number;
  compact?: boolean;
}

export default function ArabicFontSizeControl({
  value,
  compact = false,
}: ArabicFontSizeControlProps) {
  const currentIndex = ARABIC_FONT_SIZES.reduce(
    (bestIdx, s, idx) =>
      Math.abs(s - value) < Math.abs(ARABIC_FONT_SIZES[bestIdx] - value)
        ? idx
        : bestIdx,
    0
  );

  const handleStep = (delta: number) => {
    const nextIdx = Math.max(
      0,
      Math.min(ARABIC_FONT_SIZES.length - 1, currentIndex + delta)
    );
    saveArabicSize(ARABIC_FONT_SIZES[nextIdx]);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={currentIndex <= 0}
            aria-label="Perkecil ukuran teks Arab"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-base font-bold text-slate-700 transition hover:border-teal-500/40 disabled:opacity-40 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
          >
            &minus;
          </button>

          <span className="min-w-[54px] rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-center font-mono text-sm font-bold text-teal-700 dark:text-teal-300">
            {value}px
          </span>

          <button
            type="button"
            onClick={() => handleStep(1)}
            disabled={currentIndex >= ARABIC_FONT_SIZES.length - 1}
            aria-label="Perbesar ukuran teks Arab"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-base font-bold text-slate-700 transition hover:border-teal-500/40 disabled:opacity-40 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
          >
            +
          </button>
        </div>

        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Skala 12&ndash;40
        </span>
      </div>

      {/* Slider */}
      <input
        type="range"
        min={0}
        max={ARABIC_FONT_SIZES.length - 1}
        step={1}
        value={currentIndex}
        onChange={(e) =>
          saveArabicSize(ARABIC_FONT_SIZES[Number(e.target.value)] ?? 20)
        }
        aria-label="Slider ukuran teks Arab"
        className="h-1.5 w-full cursor-pointer accent-teal-600 dark:accent-teal-400"
      />

      {/* Pilihan cepat */}
      {!compact && (
        <div className="flex flex-wrap gap-1.5">
          {ARABIC_FONT_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => saveArabicSize(sz)}
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                value === sz
                  ? "border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300"
                  : "border-stone-200 bg-stone-50 text-slate-600 hover:border-teal-500/30 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-400"
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
