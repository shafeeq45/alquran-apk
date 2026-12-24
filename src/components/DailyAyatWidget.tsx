"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchDailyAyat,
  getCachedDailyAyat,
  type DailyAyatData,
} from "@/lib/dailyAyat";
import { formatLocalDateKey } from "@/lib/prayerTimes";

export default function DailyAyatWidget() {
  const [ayat, setAyat] = useState<DailyAyatData | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const todayKey = formatLocalDateKey(new Date());
    const cached = getCachedDailyAyat(todayKey);

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cached && !cancelled) {
        setAyat(cached);
        return;
      }

      fetchDailyAyat(new Date())
        .then((data) => {
          if (!cancelled) setAyat(data);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const handleCopy = async () => {
    if (!ayat) return;
    const text = `${ayat.teksArab}\n\n"${ayat.teksIndonesia}"\n(QS. ${ayat.namaLatin}: ${ayat.nomorAyat})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir
    }
  };

  if (error && !ayat) {
    return null;
  }

  return (
    <section
      aria-label="Ayat Hari Ini"
      className="mb-6 rounded-2xl border border-teal-700/15 bg-white/85 p-4 shadow-xs backdrop-blur-md sm:p-5 dark:border-teal-500/20 dark:bg-slate-800/75"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded-full bg-teal-50 px-2.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/80 dark:text-teal-300">
            Ayat Hari Ini
          </span>
          {ayat && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              {ayat.tema}
            </span>
          )}
        </div>

        {ayat && (
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            QS. {ayat.namaLatin}: {ayat.nomorAyat}
          </span>
        )}
      </div>

      {!ayat ? (
        <div className="mt-3 space-y-2">
          <div className="h-8 w-full animate-pulse rounded-lg bg-stone-100 dark:bg-slate-700/50" />
          <div className="h-4 w-4/5 animate-pulse rounded-lg bg-stone-100 dark:bg-slate-700/50" />
        </div>
      ) : (
        <>
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic mt-3 text-right text-2xl leading-[2.2] text-slate-900 dark:text-slate-50"
          >
            {ayat.teksArab}
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            &ldquo;{ayat.teksIndonesia}&rdquo;
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-600/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-teal-400/40"
            >
              <span>{copied ? "Tersalin!" : "Salin"}</span>
            </button>
            <Link
              href={`/surat/${ayat.nomorSurat}?ayat=${ayat.nomorAyat}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <span>Buka Surat</span>
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
