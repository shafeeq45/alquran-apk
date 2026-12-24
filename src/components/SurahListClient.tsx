"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { SurahSummary } from "@/lib/quran";
import {
  getRawLastRead,
  parseLastRead,
  subscribeStorage,
} from "@/lib/storage";
import PrayerDashboard from "./PrayerDashboard";
import ThemeToggle from "./ThemeToggle";

interface SurahListClientProps {
  surahs: SurahSummary[];
}

function normalizeQuery(text: string): string {
  return text.toLowerCase().replace(/[-'\s]+/g, "");
}

export default function SurahListClient({ surahs }: SurahListClientProps) {
  const [query, setQuery] = useState("");
  const rawLastRead = useSyncExternalStore(
    subscribeStorage,
    getRawLastRead,
    () => null
  );
  const lastRead = useMemo(() => parseLastRead(rawLastRead), [rawLastRead]);

  const filteredSurahs = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return surahs;

    const lower = trimmed.toLowerCase();
    const normalized = normalizeQuery(trimmed);

    return surahs.filter(
      (s) =>
        s.namaLatin.toLowerCase().includes(lower) ||
        normalizeQuery(s.namaLatin).includes(normalized) ||
        s.arti.toLowerCase().includes(lower) ||
        String(s.nomor) === trimmed
    );
  }, [query, surahs]);

  return (
    <div className="min-h-screen pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Al-Qur&apos;an Digital
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              114 Surat • Terjemahan &amp; Murattal
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        <PrayerDashboard />

        {lastRead && (
          <Link
            href={`/surat/${lastRead.nomor}#ayat-${lastRead.ayat}`}
            className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-teal-700/20 bg-gradient-to-r from-teal-700 to-emerald-700 p-4 text-white shadow-sm transition hover:brightness-105 dark:border-teal-500/20 dark:from-teal-800 dark:to-emerald-900"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-teal-100">
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M6 2a2 2 0 0 0-2 2v18l8-4 8 4V4a2 2 0 0 0-2-2H6Z" />
                </svg>
                <span>Lanjutkan Membaca</span>
              </div>
              <p className="mt-1 truncate text-base font-semibold">
                {lastRead.namaLatin} • Ayat {lastRead.ayat}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="font-arabic text-2xl leading-none text-teal-50">
                {lastRead.namaArab}
              </span>
              <svg
                className="h-5 w-5 text-teal-100"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </div>
          </Link>
        )}

        <div className="relative mb-5">
          <svg
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari surat berdasarkan nama Latin atau arti..."
            aria-label="Cari surat berdasarkan nama Latin atau arti"
            className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-800 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:ring-teal-400/15"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {filteredSurahs.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Tidak ditemukan surat untuk &ldquo;{query}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-3 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Tampilkan Semua Surat
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredSurahs.map((surah) => (
              <Link
                key={surah.nomor}
                href={`/surat/${surah.nomor}`}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition hover:border-teal-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/70 dark:hover:border-teal-500/40"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-sm font-semibold text-teal-800 transition group-hover:bg-teal-700 group-hover:text-white dark:bg-teal-950/80 dark:text-teal-300 dark:group-hover:bg-teal-600 dark:group-hover:text-white">
                    {surah.nomor}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {surah.namaLatin}
                    </h2>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {surah.arti}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {surah.tempatTurun} • {surah.jumlahAyat} Ayat
                    </p>
                  </div>
                </div>
                <span
                  lang="ar"
                  dir="rtl"
                  className="font-arabic shrink-0 text-2xl leading-relaxed text-teal-800 dark:text-teal-300"
                >
                  {surah.nama}
                </span>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
