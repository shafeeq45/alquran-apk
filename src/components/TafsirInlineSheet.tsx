"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchSurahTafsir,
  getCachedSurahTafsir,
  splitTafsirParagraphs,
} from "@/lib/tafsir";

interface TafsirInlineSheetProps {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  arabicText?: string;
  onClose: () => void;
}

export default function TafsirInlineSheet({
  surahNumber,
  surahName,
  ayahNumber,
  arabicText,
  onClose,
}: TafsirInlineSheetProps) {
  const [tafsirText, setTafsirText] = useState<string | null>(() => {
    const cached = getCachedSurahTafsir(surahNumber);
    return cached?.tafsir.find((t) => t.ayat === ayahNumber)?.teks ?? null;
  });
  const [loading, setLoading] = useState(tafsirText === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tafsirText !== null) return;
    let cancelled = false;
    fetchSurahTafsir(surahNumber)
      .then((data) => {
        if (cancelled) return;
        const found = data.tafsir.find((t) => t.ayat === ayahNumber)?.teks;
        if (found) {
          setTafsirText(found);
        } else {
          setError("Tafsir untuk ayat ini belum tersedia.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat tafsir."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [surahNumber, ayahNumber, tafsirText]);

  const paragraphs = tafsirText ? splitTafsirParagraphs(tafsirText) : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tafsir QS. ${surahName} ayat ${ayahNumber}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
      >
        <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-3 sepia:border-[#d8cbb0] dark:border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Tafsir QS. {surahName}: {ayahNumber}
            </h2>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Tafsir Kemenag RI (via equran.id v2)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-stone-100 dark:hover:bg-white/5"
          >
            Tutup
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {arabicText && (
            <p
              lang="ar"
              dir="rtl"
              className="font-arabic mb-4 rounded-xl border border-stone-200/70 bg-stone-50/70 px-3 py-2.5 text-right text-2xl leading-[2.2] text-slate-900 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#2b241c] dark:border-white/[0.06] dark:bg-[#111315] dark:text-[#f1f0ea]"
            >
              {arabicText}
            </p>
          )}

          {loading ? (
            <div className="space-y-2.5">
              <div className="h-4 w-full animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
              <div className="h-4 w-full animate-pulse rounded bg-stone-200/70 dark:bg-white/5" />
            </div>
          ) : error ? (
            <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </p>
          ) : (
            <div className="space-y-3 text-sm leading-relaxed text-slate-700 sepia:text-[#3b2f24] dark:text-slate-300">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-stone-200/80 px-4 py-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.08]">
          <Link
            href={`/tafsir?surat=${surahNumber}&ayat=${ayahNumber}`}
            onClick={onClose}
            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
          >
            Buka di Halaman Tafsir
          </Link>
        </div>
      </div>
    </div>
  );
}
