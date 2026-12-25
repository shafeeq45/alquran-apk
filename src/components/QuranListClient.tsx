"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { JUZ_LIST } from "@/lib/juz";
import { resolveAyahPage } from "@/lib/mushaf";
import { listOfflineAudioMeta } from "@/lib/offlineAudio";
import { getOfflineKeys } from "@/lib/offlineDb";
import { type QariKey, type SurahSummary } from "@/lib/quran";
import {
  BOOKMARK_COLOR_STYLES,
  clearBookmarkForLabel,
  createCustomBookmarkLabel,
  deleteCustomBookmarkLabel,
  getRawBookmarkLabels,
  getRawLastRead,
  getStoredQari,
  getStoredReadingView,
  parseBookmarkLabels,
  subscribeStorage,
  type BookmarkColor,
  type ReadingViewMode,
} from "@/lib/storage";
import MobileBottomNav from "./MobileBottomNav";
import SurahOfflineDownloadModal from "./SurahOfflineDownloadModal";

interface QuranListClientProps {
  surahs: SurahSummary[];
}

type QuranTab = "surah" | "juz" | "bookmark";

function normalizeQuery(text: string): string {
  return text.toLowerCase().replace(/[-'\s]+/g, "");
}

function SurahStarIcon({ number }: { number: number }) {
  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 40 40"
        className="h-10 w-10 text-teal-700/70 dark:text-teal-400/70"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="8"
          y="8"
          width="24"
          height="24"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <rect
          x="8"
          y="8"
          width="24"
          height="24"
          rx="3"
          transform="rotate(45 20 20)"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
        {number}
      </span>
    </div>
  );
}

export default function QuranListClient({ surahs }: QuranListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const activeTab: QuranTab =
    tabParam === "juz"
      ? "juz"
      : tabParam === "bookmark"
      ? "bookmark"
      : "surah";

  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [jumpPageInput, setJumpPageInput] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [downloadModalSurah, setDownloadModalSurah] =
    useState<SurahSummary | null>(null);
  const [savedAudioSurahs, setSavedAudioSurahs] = useState<Set<number>>(
    () => new Set()
  );
  const [savedTextSurahs, setSavedTextSurahs] = useState<Set<number>>(
    () => new Set()
  );
  const [note, setNote] = useState<string | null>(null);

  const refreshOfflineBadges = useCallback(async () => {
    const [audioList, surahKeys] = await Promise.all([
      listOfflineAudioMeta(),
      getOfflineKeys("surahs"),
    ]);
    setSavedAudioSurahs(new Set(audioList.map((a) => a.surahNumber)));
    setSavedTextSurahs(new Set(surahKeys.map((k) => Number(k))));
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void refreshOfflineBadges(), 0);
    return () => window.clearTimeout(t);
  }, [refreshOfflineBadges]);

  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<BookmarkColor>("rose");

  const qari = useSyncExternalStore<QariKey>(
    subscribeStorage,
    getStoredQari,
    () => "05"
  );
  const readingView = useSyncExternalStore<ReadingViewMode>(
    subscribeStorage,
    getStoredReadingView,
    () => "mushaf"
  );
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

  const bookmarkLabels = useMemo(
    () => parseBookmarkLabels(rawLabels, rawLegacyLastRead),
    [rawLabels, rawLegacyLastRead]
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

  const handleTabChange = (tab: QuranTab) => {
    if (tab === "surah") {
      router.replace("/quran", { scroll: false });
    } else {
      router.replace(`/quran?tab=${tab}`, { scroll: false });
    }
  };

  const handleJumpToPage = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpPageInput);
    if (Number.isInteger(num) && num >= 1 && num <= 604) {
      router.push(`/halaman/${num}`);
    } else {
      setNote("Masukkan nomor halaman 1–604.");
      window.setTimeout(() => setNote(null), 2500);
    }
  };

  // Buka surat sesuai preferensi 2 mode seragam (Mushaf 15 Baris vs Mode Daftar)
  const handleOpenSurah = async (surah: SurahSummary) => {
    if (readingView === "list") {
      router.push(`/surat/${surah.nomor}`);
      return;
    }
    if (surah.startPage) {
      router.push(`/halaman/${surah.startPage}?s=${surah.nomor}&a=1`);
      return;
    }
    await handleOpenMushaf(surah.nomor, 1);
  };

  // Buka juz langsung di halaman Mushaf awalnya (indeks resmi 604 halaman)
  const handleOpenMushaf = async (surahNumber: number, ayat: number) => {
    const key = `${surahNumber}:${ayat}`;
    if (openingKey) return;
    setOpeningKey(key);
    try {
      const page = await resolveAyahPage(surahNumber, ayat);
      router.push(`/halaman/${page}?s=${surahNumber}&a=${ayat}`);
    } catch {
      setNote("Gagal memuat indeks halaman. Membuka Mode Surat sebagai gantinya.");
      router.push(`/surat/${surahNumber}?ayat=${ayat}`);
    } finally {
      setOpeningKey(null);
    }
  };

  const handleCreateLabel = () => {
    const created = createCustomBookmarkLabel(newLabelName, newLabelColor);
    if (created) setNewLabelName("");
  };

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-[#f1f0ea] dark:hover:bg-white/10"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo.svg"
              alt="Logo BilalQur'an"
              className="h-6 w-6 rounded-md"
            />
            <h1 className="text-base font-bold tracking-tight text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Baca Qur&apos;an
            </h1>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSearch((v) => !v)}
              aria-label="Cari surat atau juz"
              aria-expanded={showSearch}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                showSearch
                  ? "bg-teal-500/15 text-teal-700 dark:text-teal-400"
                  : "text-slate-600 hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-slate-300 dark:hover:bg-white/10"
              }`}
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
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setShowInfo((v) => !v)}
              aria-label="Info daftar baca"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-stone-200/70 sepia:text-[#2b241c] dark:text-slate-300 dark:hover:bg-white/10"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <circle cx="12" cy="5" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="12" cy="19" r="1.75" />
              </svg>
            </button>
          </div>
        </div>

        {showSearch && (
          <div className="mx-auto max-w-3xl border-t border-stone-200/70 px-4 py-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.06]">
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeTab === "juz"
                  ? "Cari juz (1-30) atau nama surat..."
                  : "Cari surat berdasarkan nama atau arti..."
              }
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-[#f1f0ea]"
            />
          </div>
        )}

        {/* Pintasan lompat halaman 1–604 */}
        <form
          onSubmit={handleJumpToPage}
          className="mx-auto flex max-w-3xl items-center justify-end gap-1.5 border-t border-stone-200/70 px-4 py-1.5 sepia:border-[#d8cbb0] dark:border-white/[0.06]"
        >
          <label
            htmlFor="jump-page"
            className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            Lompat ke halaman
          </label>
          <input
            id="jump-page"
            type="number"
            min={1}
            max={604}
            value={jumpPageInput}
            onChange={(e) => setJumpPageInput(e.target.value)}
            placeholder="1–604"
            className="w-20 rounded-lg border border-stone-200 bg-white px-2 py-1 text-center text-xs font-semibold outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-[#f1f0ea]"
          />
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Buka
          </button>
        </form>

        <div
          role="tablist"
          aria-label="Navigasi daftar Qur'an"
          className="mx-auto grid max-w-3xl grid-cols-3 border-t border-stone-200/70 sepia:border-[#d8cbb0] dark:border-white/[0.06]"
        >
          {(
            [
              { id: "surah", label: "SURAH" },
              { id: "juz", label: "JUZ" },
              { id: "bookmark", label: "BOOKMARK" },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.id)}
                className={`border-b-2 py-2.5 text-xs font-semibold tracking-wider transition ${
                  isActive
                    ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4">
        {note && (
          <p className="mt-3 rounded-xl border border-teal-500/20 bg-teal-500/10 px-3 py-2 text-xs text-teal-800 dark:text-teal-300">
            {note}
          </p>
        )}

        {showInfo && (
          <div className="mt-3 rounded-xl border border-stone-200 bg-white p-3.5 text-xs leading-relaxed text-slate-600 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-slate-300">
            Ketuk nama surat atau juz untuk membuka halaman Mushaf awalnya.
            Ikon <strong>headphone</strong> membuka Mode Surat &amp; Audio,
            ikon <strong>↓</strong> mengunduh audio murattal sesuai qari
            terpilih.
          </div>
        )}

        {/* TAB: SURAH */}
        {activeTab === "surah" && (
          <div className="divide-y divide-stone-200/80 sepia:divide-[#d8cbb0]/80 dark:divide-white/[0.08]">
            {filteredSurahs.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Tidak ditemukan surat untuk &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredSurahs.map((surah) => {
                const isOfflineSaved =
                  savedAudioSurahs.has(surah.nomor) ||
                  savedTextSurahs.has(surah.nomor);
                return (
                <div
                  key={surah.nomor}
                  className="flex items-center justify-between gap-2 py-3 transition hover:bg-stone-100/60 sepia:hover:bg-[#ebe0c5]/40 dark:hover:bg-white/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenSurah(surah)}
                    disabled={openingKey !== null}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60 sm:gap-3.5"
                  >
                    <SurahStarIcon number={surah.nomor} />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-sm font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                        {surah.namaLatin}
                        {openingKey === `${surah.nomor}:1` && (
                          <span className="ml-2 text-[11px] font-normal text-teal-600">
                            membuka...
                          </span>
                        )}
                      </h2>
                      <p className="mt-0.5 whitespace-nowrap text-[10.5px] font-medium tracking-wide text-slate-500 uppercase sm:text-[11px] sepia:text-[#6b5a48] dark:text-slate-400">
                        {surah.tempatTurun} | {surah.jumlahAyat} AYAT
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    <span
                      lang="ar"
                      dir="rtl"
                      className="font-arabic mr-0.5 text-xl leading-none text-teal-700 sm:mr-1 sm:text-2xl dark:text-teal-400"
                    >
                      {surah.nama}
                    </span>

                    <Link
                      href={`/surat/${surah.nomor}`}
                      aria-label={`Mode Surat & Audio ${surah.namaLatin}`}
                      title="Mode Surat & Audio"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200/80 text-slate-500 transition hover:border-teal-500/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:text-[#6b5a48] dark:border-white/[0.08] dark:text-slate-400 dark:hover:border-teal-400/40 dark:hover:text-teal-400"
                    >
                      <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                      </svg>
                    </Link>

                    <button
                      type="button"
                      onClick={() => setDownloadModalSurah(surah)}
                      aria-label={`Unduh offline ${surah.namaLatin}`}
                      title={
                        isOfflineSaved
                          ? "Tersimpan offline (ketuk untuk kelola)"
                          : `Unduh ${surah.namaLatin} untuk offline`
                      }
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                        savedAudioSurahs.has(surah.nomor)
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : isOfflineSaved
                          ? "border-teal-500/40 text-teal-600 dark:text-teal-400"
                          : "border-stone-200/80 text-slate-500 hover:border-teal-500/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:text-[#6b5a48] dark:border-white/[0.08] dark:text-slate-400 dark:hover:border-teal-400/40 dark:hover:text-teal-400"
                      }`}
                    >
                      {savedAudioSurahs.has(surah.nomor) ? (
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M12 3v12m0 0-4-4m4 4 4-4" />
                          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB: JUZ */}
        {activeTab === "juz" && (
          <div className="divide-y divide-stone-200/80 sepia:divide-[#d8cbb0]/80 dark:divide-white/[0.08]">
            {filteredJuz.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Tidak ditemukan juz untuk &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredJuz.map((j) => (
                <button
                  key={j.juz}
                  type="button"
                  onClick={() => handleOpenMushaf(j.startSurah, j.startAyat)}
                  disabled={openingKey !== null}
                  className="flex w-full items-center gap-3.5 py-3.5 text-left transition hover:bg-stone-100/60 disabled:opacity-60 sepia:hover:bg-[#ebe0c5]/40 dark:hover:bg-white/[0.02]"
                >
                  <SurahStarIcon number={j.juz} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                      Juz {j.juz} &bull; {j.startSurahName} {j.startAyat} &ndash;{" "}
                      {j.endSurahName} {j.endAyat}
                      {openingKey === `${j.startSurah}:${j.startAyat}` && (
                        <span className="ml-2 text-[11px] font-normal text-teal-600">
                          membuka...
                        </span>
                      )}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                      {j.note}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {/* TAB: BOOKMARK */}
        {activeTab === "bookmark" && (
          <div className="pt-4">
            <div className="divide-y divide-stone-200/80 rounded-2xl border border-stone-200/80 bg-white px-4 sepia:divide-[#d8cbb0]/80 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#181b1e]">
              {bookmarkLabels.map((lbl) => {
                const style = BOOKMARK_COLOR_STYLES[lbl.color];
                return (
                  <div
                    key={lbl.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                        <span className="text-sm font-semibold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                          {lbl.name}
                        </span>
                      </div>
                      {lbl.position ? (
                        <p className="mt-0.5 truncate text-xs text-slate-500 sepia:text-[#6b5a48] dark:text-slate-400">
                          {lbl.position.namaLatin} &bull; Ayat{" "}
                          {lbl.position.ayat}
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
                            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
                          >
                            Buka
                          </Link>
                          <button
                            type="button"
                            onClick={() => clearBookmarkForLabel(lbl.id)}
                            className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-stone-100 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/5"
                          >
                            Kosongkan
                          </button>
                        </>
                      )}
                      {!lbl.isDefault && (
                        <button
                          type="button"
                          onClick={() => deleteCustomBookmarkLabel(lbl.id)}
                          className="rounded-lg px-2 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-2xl border border-stone-200/80 bg-white p-4 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
              <p className="mb-2.5 text-xs font-semibold text-slate-800 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                Buat Label Pembatas Custom
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Nama label (mis. Tadabbur)"
                  maxLength={20}
                  className="min-w-[150px] flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
                />
                <div className="flex items-center gap-1.5">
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
                          : "opacity-60 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCreateLabel}
                  disabled={!newLabelName.trim()}
                  className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                >
                  Tambah
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <MobileBottomNav
        active={activeTab === "bookmark" ? "bookmark" : "quran"}
      />

      {downloadModalSurah && (
        <SurahOfflineDownloadModal
          surah={downloadModalSurah}
          defaultQori={qari}
          onClose={() => setDownloadModalSurah(null)}
          onDownloaded={() => void refreshOfflineBadges()}
        />
      )}
    </div>
  );
}
