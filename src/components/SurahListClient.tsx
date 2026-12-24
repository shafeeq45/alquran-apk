"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { JUZ_LIST } from "@/lib/juz";
import type { SurahSummary } from "@/lib/quran";
import {
  BOOKMARK_COLOR_STYLES,
  getRawBookmarkLabels,
  getRawLastRead,
  parseBookmarkLabels,
  subscribeStorage,
} from "@/lib/storage";
import DailyAyatWidget from "./DailyAyatWidget";
import PrayerDashboard from "./PrayerDashboard";
import ThemeToggle from "./ThemeToggle";

interface SurahListClientProps {
  surahs: SurahSummary[];
}

type BrowseTab = "surat" | "juz";

function normalizeQuery(text: string): string {
  return text.toLowerCase().replace(/[-'\s]+/g, "");
}

export default function SurahListClient({ surahs }: SurahListClientProps) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<BrowseTab>("surat");

  const rawLabels = useSyncExternalStore(
    subscribeStorage,
    getRawBookmarkLabels,
    () => null
  );
  const rawLegacyLastRead = useSyncExternalStore(
    subscribeStorage,
    getRawLastRead,
    () => null
  );

  const activeBookmarks = useMemo(() => {
    const labels = parseBookmarkLabels(rawLabels, rawLegacyLastRead);
    return labels.filter((label) => label.position !== null);
  }, [rawLabels, rawLegacyLastRead]);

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

  const filteredJuz = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return JUZ_LIST;

    const lower = trimmed.toLowerCase();
    const normalized = normalizeQuery(trimmed);
    const matchingSurahNumbers = new Set(filteredSurahs.map((s) => s.nomor));

    return JUZ_LIST.filter((j) => {
      if (String(j.juz) === trimmed || `juz ${j.juz}`.includes(lower)) {
        return true;
      }
      if (
        j.startSurahName.toLowerCase().includes(lower) ||
        j.endSurahName.toLowerCase().includes(lower) ||
        normalizeQuery(j.startSurahName).includes(normalized) ||
        normalizeQuery(j.endSurahName).includes(normalized) ||
        j.note.toLowerCase().includes(lower)
      ) {
        return true;
      }
      for (const num of matchingSurahNumbers) {
        if (num >= j.startSurah && num <= j.endSurah) return true;
      }
      return false;
    });
  }, [query, filteredSurahs]);

  return (
    <div className="min-h-screen pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              BilalQur&apos;an
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Al-Qur&apos;an Digital, Jadwal Sholat &amp; Pengingat Harian
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        <PrayerDashboard />

        <DailyAyatWidget />

        {/* Multi-Bookmark Quick Access */}
        {activeBookmarks.length > 0 && (
          <section aria-label="Pembatas bacaan" className="mb-5">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Lanjutkan Pembatas
            </p>
            <div className="flex flex-wrap gap-2.5">
              {activeBookmarks.map((label) => {
                const pos = label.position;
                if (!pos) return null;
                const style = BOOKMARK_COLOR_STYLES[label.color];

                return (
                  <Link
                    key={label.id}
                    href={`/surat/${pos.nomor}?ayat=${pos.ayat}`}
                    className={`flex min-w-[170px] flex-1 items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-sm transition hover:brightness-105 ${style.chip}`}
                  >
                    <div className="min-w-0">
                      <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
                        {label.name}
                      </span>
                      <p className="mt-1 truncate text-sm font-semibold">
                        {pos.namaLatin} • Ayat {pos.ayat}
                      </p>
                    </div>
                    <span className="font-arabic shrink-0 text-xl leading-none opacity-90">
                      {pos.namaArab}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Kolom Pencarian */}
        <div className="relative mb-3">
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
            placeholder={
              activeTab === "surat"
                ? "Cari surat berdasarkan nama Latin atau arti..."
                : "Cari juz (1-30) atau nama surat..."
            }
            aria-label="Cari surat atau juz"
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

        {/* Tab Switcher: Per Surat | Per Juz */}
        <div
          role="tablist"
          aria-label="Tampilan daftar Al-Qur'an"
          className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200/90 bg-stone-100/80 p-1 dark:border-slate-800 dark:bg-slate-800/70"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "surat"}
            onClick={() => setActiveTab("surat")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === "surat"
                ? "bg-white text-teal-800 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Per Surat (114)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "juz"}
            onClick={() => setActiveTab("juz")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === "juz"
                ? "bg-white text-teal-800 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Per Juz (30)
          </button>
        </div>

        {/* Daftar Surat atau Juz */}
        {activeTab === "surat" ? (
          filteredSurahs.length === 0 ? (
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
          )
        ) : filteredJuz.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Tidak ditemukan juz untuk &ldquo;{query}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-3 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Tampilkan Semua Juz
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredJuz.map((j) => (
              <Link
                key={j.juz}
                href={`/surat/${j.startSurah}?ayat=${j.startAyat}`}
                className="group flex items-center gap-3.5 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition hover:border-teal-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/70 dark:hover:border-teal-500/40"
              >
                <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition group-hover:bg-teal-700 group-hover:text-white dark:bg-teal-950/80 dark:text-teal-300 dark:group-hover:bg-teal-600 dark:group-hover:text-white">
                  <span className="text-[9px] font-semibold uppercase opacity-75">
                    Juz
                  </span>
                  <span className="text-sm leading-none font-bold">
                    {j.juz}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {j.startSurahName} {j.startAyat} &ndash; {j.endSurahName}{" "}
                    {j.endAyat}
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {j.note}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
