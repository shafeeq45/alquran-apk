"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { JUZ_LIST } from "@/lib/juz";
import type { SurahSummary } from "@/lib/quran";
import {
  BOOKMARK_COLOR_STYLES,
  clearBookmarkForLabel,
  createCustomBookmarkLabel,
  deleteCustomBookmarkLabel,
  getRawBookmarkLabels,
  getRawLastRead,
  getStoredTheme,
  parseBookmarkLabels,
  saveTheme,
  subscribeStorage,
  type BookmarkColor,
  type ThemeMode,
} from "@/lib/storage";
import DailyAyatWidget from "./DailyAyatWidget";
import PrayerDashboard from "./PrayerDashboard";
import ThemeToggle, { applyThemeClass } from "./ThemeToggle";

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
  const [showBookmarksModal, setShowBookmarksModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<BookmarkColor>("rose");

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
  const currentTheme = useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    getStoredTheme,
    () => "light"
  );

  const allBookmarkLabels = useMemo(
    () => parseBookmarkLabels(rawLabels, rawLegacyLastRead),
    [rawLabels, rawLegacyLastRead]
  );

  const activeBookmarks = useMemo(
    () => allBookmarkLabels.filter((label) => label.position !== null),
    [allBookmarkLabels]
  );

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

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const handleCreateLabel = () => {
    const created = createCustomBookmarkLabel(newLabelName, newLabelColor);
    if (created) setNewLabelName("");
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/90 backdrop-blur-md sepia:border-[#e3d6b8] sepia:bg-[#f3ead3]/90 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo.svg"
              alt="Logo BilalQur'an"
              className="h-8 w-8 rounded-lg shadow-xs"
            />
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg sepia:text-[#3b2f24] dark:text-slate-100">
                BilalQur&apos;an
              </h1>
              <p className="text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                Al-Qur&apos;an Digital, Jadwal Sholat &amp; Pengingat Harian
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4">
        {/* Atas: Jadwal Sholat & Jam */}
        <PrayerDashboard />

        {/* Tengah: Ayat Hari Ini */}
        <DailyAyatWidget />

        {/* Pintasan: Chip Lanjutkan Pembatas */}
        {activeBookmarks.length > 0 && (
          <section aria-label="Pembatas bacaan" className="mb-5">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase sepia:text-[#6b5a48] dark:text-slate-400">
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
                    className={`flex min-w-[165px] flex-1 items-center justify-between gap-3 rounded-2xl border p-3 shadow-sm transition hover:brightness-105 ${style.chip}`}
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

        {/* Grid Menu Panel (2 kolom HP, 3 kolom desktop) */}
        <section aria-label="Menu Utama" className="mb-6">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase sepia:text-[#6b5a48] dark:text-slate-400">
            Menu Cepat
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => scrollToSection("quran-list")}
              className="flex items-center gap-3 rounded-2xl border border-stone-200/90 bg-white/90 p-3 text-left shadow-xs transition hover:border-teal-600/40 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/75 dark:hover:border-teal-500/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                  Al-Qur&apos;an
                </p>
                <p className="truncate text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  114 Surat &amp; 30 Juz
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowBookmarksModal(true)}
              className="flex items-center gap-3 rounded-2xl border border-stone-200/90 bg-white/90 p-3 text-left shadow-xs transition hover:border-teal-600/40 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/75 dark:hover:border-teal-500/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                  Pembatas
                </p>
                <p className="truncate text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  {activeBookmarks.length} aktif • Kelola label
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new Event("bilalquran-open-calm"))
              }
              className="flex items-center gap-3 rounded-2xl border border-stone-200/90 bg-white/90 p-3 text-left shadow-xs transition hover:border-teal-600/40 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/75 dark:hover:border-teal-500/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                  Mode Tenang
                </p>
                <p className="truncate text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Fokus jam &amp; ayat
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new Event("bilalquran-open-alarm"))
              }
              className="flex items-center gap-3 rounded-2xl border border-stone-200/90 bg-white/90 p-3 text-left shadow-xs transition hover:border-teal-600/40 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/75 dark:hover:border-teal-500/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                  Alarm &amp; Waktu
                </p>
                <p className="truncate text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Adzan &amp; koreksi menit
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="col-span-2 flex items-center gap-3 rounded-2xl border border-stone-200/90 bg-white/90 p-3 text-left shadow-xs transition hover:border-teal-600/40 sm:col-span-2 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/75 dark:hover:border-teal-500/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-slate-700 dark:bg-slate-700/70 dark:text-slate-200">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                  Tampilan &amp; Info
                </p>
                <p className="truncate text-[11px] text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                  Tema Terang / Kertas / Gelap &amp; sumber data
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Daftar Al-Qur'an: Pencarian & Tab Per Surat / Per Juz */}
        <section id="quran-list" className="scroll-mt-20">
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
              className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-800 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] sepia:text-[#3b2f24] dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:ring-teal-400/15"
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

          <div
            role="tablist"
            aria-label="Tampilan daftar Al-Qur'an"
            className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200/90 bg-stone-100/80 p-1 sepia:border-[#e3d6b8] sepia:bg-[#ebe0c5] dark:border-slate-800 dark:bg-slate-800/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "surat"}
              onClick={() => setActiveTab("surat")}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                activeTab === "surat"
                  ? "bg-white text-teal-800 shadow-xs sepia:bg-[#fbf5e6] dark:bg-slate-900 dark:text-teal-300"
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
                  ? "bg-white text-teal-800 shadow-xs sepia:bg-[#fbf5e6] dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Per Juz (30)
            </button>
          </div>

          {activeTab === "surat" ? (
            filteredSurahs.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/60">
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
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition hover:border-teal-600/40 hover:shadow-sm sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/70 dark:hover:border-teal-500/40"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-sm font-semibold text-teal-800 transition group-hover:bg-teal-700 group-hover:text-white dark:bg-teal-950/80 dark:text-teal-300 dark:group-hover:bg-teal-600 dark:group-hover:text-white">
                        {surah.nomor}
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                          {surah.namaLatin}
                        </h2>
                        <p className="truncate text-xs text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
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
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/60">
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
                  className="group flex items-center gap-3.5 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition hover:border-teal-600/40 hover:shadow-sm sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-800 dark:bg-slate-800/70 dark:hover:border-teal-500/40"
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
                    <h2 className="truncate text-sm font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                      {j.startSurahName} {j.startAyat} &ndash; {j.endSurahName}{" "}
                      {j.endAyat}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                      {j.note}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Bottom Navigation Bar Mobile */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 backdrop-blur-md md:hidden sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6]/95 dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-300"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
            <span>Beranda</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection("quran-list")}
            className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <span>Qur&apos;an</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBookmarksModal(true)}
            className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
            <span>Pembatas</span>
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new Event("bilalquran-open-calm"))
            }
            className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <span>Tenang</span>
          </button>
        </div>
      </nav>

      {/* Modal Ringkasan & Kelola Pembatas */}
      {showBookmarksModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kelola Pembatas"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                Pembatas Bacaan
              </h2>
              <button
                type="button"
                onClick={() => setShowBookmarksModal(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>

            <div className="max-h-64 space-y-2.5 overflow-y-auto">
              {allBookmarkLabels.map((lbl) => {
                const style = BOOKMARK_COLOR_STYLES[lbl.color];
                return (
                  <div
                    key={lbl.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 p-3 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                        <span className="text-xs font-semibold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                          {lbl.name}
                        </span>
                      </div>
                      {lbl.position ? (
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {lbl.position.namaLatin} • Ayat {lbl.position.ayat}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-slate-400">
                          Belum ada ayat ditandai
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {lbl.position && (
                        <>
                          <Link
                            href={`/surat/${lbl.position.nomor}?ayat=${lbl.position.ayat}`}
                            onClick={() => setShowBookmarksModal(false)}
                            className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800"
                          >
                            Buka
                          </Link>
                          <button
                            type="button"
                            onClick={() => clearBookmarkForLabel(lbl.id)}
                            className="rounded-lg border border-stone-200 px-2 py-1 text-xs text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            Kosongkan
                          </button>
                        </>
                      )}
                      {!lbl.isDefault && (
                        <button
                          type="button"
                          onClick={() => deleteCustomBookmarkLabel(lbl.id)}
                          aria-label={`Hapus label ${lbl.name}`}
                          className="rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 border-t border-stone-200 pt-3 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Buat Label Custom Baru
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Nama label (mis. Tadabbur)"
                  maxLength={20}
                  className="min-w-[140px] flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="flex items-center gap-1">
                  {(
                    ["emerald", "amber", "sky", "rose", "violet"] as BookmarkColor[]
                  ).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewLabelColor(c)}
                      aria-label={`Warna ${c}`}
                      className={`h-5 w-5 rounded-full ${BOOKMARK_COLOR_STYLES[c].dot} ${
                        newLabelColor === c
                          ? "ring-2 ring-slate-800 ring-offset-1 dark:ring-white"
                          : "opacity-60"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCreateLabel}
                  disabled={!newLabelName.trim()}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                >
                  Tambah
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tampilan & Info */}
      {showInfoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tampilan dan Informasi Aplikasi"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sepia:border-[#e3d6b8] sepia:bg-[#fbf5e6] dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 sepia:text-[#3b2f24] dark:text-slate-100">
                Tampilan &amp; Info
              </h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Pilih Tema Aplikasi
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "light", label: "Terang" },
                    { id: "sepia", label: "Kertas / Sepia" },
                    { id: "dark", label: "Gelap" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTheme(t.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition ${
                      currentTheme === t.id
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950/70 dark:text-teal-200"
                        : "border-stone-200 bg-stone-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                BilalQur&apos;an PWA
              </p>
              <p>
                Sumber teks Al-Qur&apos;an, terjemahan Indonesia, dan audio
                murattal: <strong>equran.id v2</strong>.
              </p>
              <p>
                Sumber jadwal sholat wilayah Indonesia mengacu standar{" "}
                <strong>Kemenag RI</strong> (via MyQuran &amp; Aladhan).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
