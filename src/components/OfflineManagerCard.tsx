"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchMushafPage } from "@/lib/mushaf";
import {
  clearAllOfflineAudio,
  deleteOfflineAudio,
  downloadAndSaveOfflineAudio,
  estimateAudioSizeBytes,
  getOfflineAudio,
  listOfflineAudioMeta,
  OFFLINE_DOWNLOADABLE_QARIS,
  type OfflineAudioMeta,
} from "@/lib/offlineAudio";
import {
  getOfflineKeys,
  getOfflineStats,
  idbClearAll,
  idbClearStore,
  requestPersistentStorage,
  type OfflineStats,
} from "@/lib/offlineDb";
import { getSurahDetail, type QariKey } from "@/lib/quran";
import { getOfficialSurahName, SURAH_NAMES_ID } from "@/lib/surahNames";
import { fetchSurahTafsir } from "@/lib/tafsir";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";

type DownloadTask = "none" | "quran" | "tafsir" | "audio" | "juz30";
type DeleteScope = "text" | "tafsir" | "audio" | "all";

interface FailedItem {
  id: number;
  reason: string;
}

const CARD_CLASS =
  "rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]";

function formatBytes(bytes: number | null, prefix = ""): string {
  if (bytes === null || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${prefix}${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${prefix}${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function fetchWithRetry(
  fn: () => Promise<unknown>,
  maxRetries = 3
): Promise<{ ok: boolean; reason?: string }> {
  const delays = [600, 1400, 2800];
  let lastReason = "Koneksi terputus";
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await fn();
      return { ok: true };
    } catch (err) {
      lastReason = err instanceof Error ? err.message : "Timeout / 429";
      if (attempt < maxRetries) {
        await new Promise((r) => window.setTimeout(r, delays[attempt] ?? 2500));
      }
    }
  }
  return { ok: false, reason: lastReason };
}

const SURAH_OPTIONS = Array.from({ length: 114 }, (_, i) => ({
  id: String(i + 1),
  label: `${i + 1}. ${SURAH_NAMES_ID[i + 1] ?? `Surat ${i + 1}`}`,
}));

const OFFLINE_QARI_GROUPS: CustomPickerGroup[] = [
  {
    label: "Per Surat & Per Ayat",
    accent: "emerald",
    options: OFFLINE_DOWNLOADABLE_QARIS.filter((q) => q.hasPerAyat).map((q) => ({
      id: q.id,
      label: q.name,
    })),
  },
  {
    label: "Surat Penuh Saja",
    accent: "amber",
    options: OFFLINE_DOWNLOADABLE_QARIS.filter((q) => !q.hasPerAyat).map((q) => ({
      id: q.id,
      label: q.name,
      badge: "Full",
    })),
  },
];

export default function OfflineManagerCard() {
  const [stats, setStats] = useState<OfflineStats | null>(null);
  const [savedAudios, setSavedAudios] = useState<OfflineAudioMeta[]>([]);
  const [task, setTask] = useState<DownloadTask>("none");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [textNote, setTextNote] = useState<string | null>(null);
  const [failedPages, setFailedPages] = useState<FailedItem[]>([]);
  const [tafsirNote, setTafsirNote] = useState<string | null>(null);
  const [audioNote, setAudioNote] = useState<string | null>(null);

  const [selectedQori, setSelectedQori] = useState<QariKey>("05");
  const [selectedSurah, setSelectedSurah] = useState("1");
  const [singleAudioEst, setSingleAudioEst] = useState<{
    bytes: number;
    exact: boolean;
  } | null>(null);
  const [confirmJuz30, setConfirmJuz30] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<DeleteScope | null>(null);

  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [playingMeta, setPlayingMeta] = useState<OfflineAudioMeta | null>(null);

  const cancelRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const refreshAll = useCallback(async () => {
    const [nextStats, nextAudios] = await Promise.all([
      getOfflineStats(),
      listOfflineAudioMeta(),
    ]);
    setStats(nextStats);
    setSavedAudios(nextAudios);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void refreshAll(), 0);
    return () => {
      window.clearTimeout(t);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [refreshAll]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    if (playingMeta) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${playingMeta.surahName} (Offline)`,
        artist: playingMeta.qoriName,
        album: "BilalQur'an",
      });
      navigator.mediaSession.playbackState = "playing";
    } else {
      navigator.mediaSession.playbackState = "paused";
    }
  }, [playingMeta]);

  // Hitung estimasi MB untuk pasangan (qori, surat) terpilih
  useEffect(() => {
    let cancelled = false;
    const surahNum = Number(selectedSurah) || 1;
    estimateAudioSizeBytes(selectedQori, surahNum).then((est) => {
      if (!cancelled) setSingleAudioEst(est);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedQori, selectedSurah]);

  const surahPickerGroups = useMemo<CustomPickerGroup[]>(
    () => [{ label: "Pilih Surat", accent: "sky", options: SURAH_OPTIONS }],
    []
  );

  // 1. Unduh Teks Al-Qur'an (114 surat + 604 halaman, concurrency 2, jeda 300ms, retry 3x)
  const handleDownloadQuran = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("quran");
    setFailedPages([]);
    setTextNote("Menyiapkan unduhan teks Al-Qur'an...");
    await requestPersistentStorage();

    try {
      const existingSurahs = new Set(
        (await getOfflineKeys("surahs")).map((k) => Number(k))
      );
      const existingPages = new Set(
        (await getOfflineKeys("mushafPages")).map((k) => Number(k))
      );

      const surahQueue = Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (n) => !existingSurahs.has(n)
      );
      const pageQueue = Array.from({ length: 604 }, (_, i) => i + 1).filter(
        (p) => !existingPages.has(p)
      );

      const total = surahQueue.length + pageQueue.length;
      if (total === 0) {
        await refreshAll();
        setTextNote("Selesai! Seluruh 114 surat & 604 halaman tersimpan offline.");
        setTask("none");
        return;
      }

      let done = 0;
      const fails: FailedItem[] = [];
      setProgress({ done: 0, total });

      const runQueue = async (
        items: number[],
        worker: (id: number) => Promise<unknown>,
        trackFailure: boolean
      ) => {
        for (let i = 0; i < items.length; i += 2) {
          if (cancelRef.current) return false;
          const chunk = items.slice(i, i + 2);
          await Promise.all(
            chunk.map(async (id) => {
              const res = await fetchWithRetry(() => worker(id), 3);
              if (!res.ok && trackFailure) {
                fails.push({ id, reason: res.reason ?? "Gagal dimuat" });
              }
              done += 1;
              setProgress({ done: Math.min(done, total), total });
            })
          );
          await new Promise((r) => window.setTimeout(r, 300));
        }
        return true;
      };

      const okSurah = await runQueue(
        surahQueue,
        (n) => getSurahDetail(n),
        false
      );
      if (!okSurah) {
        await refreshAll();
        setTextNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
        setTask("none");
        return;
      }

      const okPage = await runQueue(
        pageQueue,
        async (p) => {
          const data = await fetchMushafPage(p);
          if (!data || !Array.isArray(data.ayahs) || data.ayahs.length === 0) {
            throw new Error("Format tidak valid");
          }
        },
        true
      );

      const [afterSurahs, afterPages] = await Promise.all([
        getOfflineKeys("surahs"),
        getOfflineKeys("mushafPages"),
      ]);
      await refreshAll();
      setFailedPages(fails);

      const missingS = Math.max(0, 114 - afterSurahs.length);
      const missingP = Math.max(0, 604 - afterPages.length);

      if (!okPage) {
        setTextNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
      } else if (missingS === 0 && missingP === 0) {
        setTextNote("Selesai! Seluruh 114 surat & 604 halaman siap dibaca offline.");
      } else {
        setTextNote(
          `Belum lengkap: tersisa ${missingS} surat & ${missingP} halaman.`
        );
      }
    } catch {
      await refreshAll();
      setTextNote("Sebagian data gagal diunduh. Periksa koneksi & coba lagi.");
    } finally {
      setTask("none");
    }
  };

  // 2. Unduh Tafsir Kemenag (114 surat)
  const handleDownloadTafsir = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("tafsir");
    setTafsirNote("Menyiapkan unduhan Tafsir Kemenag RI...");
    await requestPersistentStorage();

    try {
      const existing = new Set(
        (await getOfflineKeys("tafsirKemenag")).map((k) => Number(k))
      );
      const queue = Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (n) => !existing.has(n)
      );

      if (queue.length === 0) {
        setTafsirNote("Selesai! Seluruh 114 Tafsir Kemenag RI tersimpan offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total: queue.length });

      for (let i = 0; i < queue.length; i += 2) {
        if (cancelRef.current) {
          await refreshAll();
          setTafsirNote("Unduhan tafsir dijeda. Klik Lanjutkan kapan saja.");
          setTask("none");
          return;
        }
        const chunk = queue.slice(i, i + 2);
        await Promise.all(
          chunk.map(async (n) => {
            await fetchWithRetry(() => fetchSurahTafsir(n, "kemenag-id"), 3);
            done += 1;
            setProgress({
              done: Math.min(done, queue.length),
              total: queue.length,
            });
          })
        );
        await new Promise((r) => window.setTimeout(r, 280));
      }

      const afterKeys = await getOfflineKeys("tafsirKemenag");
      await refreshAll();
      const missing = Math.max(0, 114 - afterKeys.length);
      setTafsirNote(
        missing === 0
          ? "Selesai! Seluruh 114 Tafsir Kemenag RI siap offline."
          : `Belum lengkap: tersisa ${missing} surat tafsir. Klik Lanjutkan saat online.`
      );
    } catch {
      await refreshAll();
      setTafsirNote("Sebagian tafsir gagal diunduh. Coba lanjutkan saat online.");
    } finally {
      setTask("none");
    }
  };

  // 3a. Unduh 1 surat audio offline
  const handleDownloadSingleAudio = async () => {
    if (task !== "none") return;
    const surahNum = Number(selectedSurah) || 1;
    const controller = new AbortController();
    abortRef.current = controller;
    setTask("audio");
    setProgress({ done: 0, total: 100 });
    setAudioNote(
      `Mengunduh ${getOfficialSurahName(surahNum, `Surat ${surahNum}`)}...`
    );

    try {
      await downloadAndSaveOfflineAudio(
        selectedQori,
        surahNum,
        (loaded, total) => {
          if (total > 0) {
            setProgress({ done: Math.round((loaded / total) * 100), total: 100 });
          }
        },
        controller.signal
      );
      await refreshAll();
      setAudioNote("Audio tersimpan offline di dalam aplikasi.");
    } catch (err) {
      setAudioNote(
        err instanceof Error ? err.message : "Gagal mengunduh audio offline."
      );
    } finally {
      abortRef.current = null;
      setTask("none");
    }
  };

  // 3b. Unduh Paket Juz 30 (78–114) setelah konfirmasi
  const handleDownloadJuz30 = async () => {
    setConfirmJuz30(false);
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("juz30");
    const juz30 = Array.from({ length: 37 }, (_, i) => 78 + i);
    setProgress({ done: 0, total: juz30.length });
    setAudioNote("Mengunduh paket Juz 30 (An-Naba' – An-Nas)...");

    let done = 0;
    let failed = 0;
    for (const s of juz30) {
      if (cancelRef.current) {
        setAudioNote(`Unduhan Juz 30 dijeda (${done}/${juz30.length}).`);
        await refreshAll();
        setTask("none");
        return;
      }
      try {
        const exists = await getOfflineAudio(selectedQori, s);
        if (!exists) {
          await downloadAndSaveOfflineAudio(selectedQori, s);
        }
      } catch {
        failed += 1;
      }
      done += 1;
      setProgress({ done, total: juz30.length });
      await new Promise((r) => window.setTimeout(r, 150));
    }

    await refreshAll();
    setAudioNote(
      failed === 0
        ? "Paket Juz 30 (37 surat) lengkap tersimpan offline!"
        : `Paket Juz 30 selesai (${failed} surat gagal, coba ulangi).`
    );
    setTask("none");
  };

  const handlePlayOfflineAudio = async (meta: OfflineAudioMeta) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingKey === meta.key) {
      audio.pause();
      setPlayingKey(null);
      setPlayingMeta(null);
      return;
    }

    const record = await getOfflineAudio(meta.qoriId, meta.surahNumber);
    if (!record) {
      setAudioNote("File audio tidak ditemukan di penyimpanan lokal.");
      return;
    }

    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const url = URL.createObjectURL(record.blob);
    blobUrlRef.current = url;
    audio.src = url;
    try {
      await audio.play();
      setPlayingKey(meta.key);
      setPlayingMeta(meta);
    } catch {
      setPlayingKey(null);
      setPlayingMeta(null);
      setAudioNote("Browser gagal memutar audio lokal.");
    }
  };

  const handleDeleteAudioItem = async (meta: OfflineAudioMeta) => {
    if (playingKey === meta.key && audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
      setPlayingMeta(null);
    }
    await deleteOfflineAudio(meta.qoriId, meta.surahNumber);
    await refreshAll();
  };

  const handleConfirmDelete = async () => {
    const scope = confirmDelete;
    setConfirmDelete(null);
    if (!scope || task !== "none") return;

    if ((scope === "audio" || scope === "all") && audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
      setPlayingMeta(null);
    }

    if (scope === "text") {
      await Promise.all([
        idbClearStore("surahs"),
        idbClearStore("mushafPages"),
        idbClearStore("mushaf15Pages"),
        idbClearStore("tajweedPages"),
        idbClearStore("tajweedSurahs"),
      ]);
      setFailedPages([]);
      setTextNote("Data teks Al-Qur'an offline telah dihapus.");
    } else if (scope === "tafsir") {
      await idbClearStore("tafsirKemenag");
      setTafsirNote("Data Tafsir Kemenag offline telah dihapus.");
    } else if (scope === "audio") {
      await clearAllOfflineAudio();
      setAudioNote("Semua audio murottal offline telah dihapus.");
    } else {
      await idbClearAll();
      setFailedPages([]);
      setTextNote("Seluruh data offline telah dibersihkan.");
      setTafsirNote(null);
      setAudioNote(null);
    }
    await refreshAll();
  };

  const handleCancel = () => {
    cancelRef.current = true;
    abortRef.current?.abort();
  };

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const missingPages = stats ? Math.max(0, 604 - stats.mushafPages) : 0;
  const missingSurahs = stats ? Math.max(0, 114 - stats.surahs) : 0;
  const quranComplete =
    stats !== null && missingSurahs === 0 && missingPages === 0;
  const tafsirComplete = stats !== null && stats.tafsirKemenag >= 114;
  const totalCategoryBytes = stats
    ? stats.textBytes + stats.tafsirBytes + stats.audioBytes
    : 0;

  return (
    <div className="space-y-4">
      <audio
        ref={audioRef}
        onEnded={() => {
          setPlayingKey(null);
          setPlayingMeta(null);
        }}
        onError={() => {
          setPlayingKey(null);
          setPlayingMeta(null);
        }}
      />

      {/* Ringkasan Total Penyimpanan Offline */}
      <div className="flex items-center justify-between rounded-2xl border border-teal-600/25 bg-teal-500/[0.07] px-4 py-3 text-xs dark:border-teal-400/20 dark:bg-teal-500/10">
        <div>
          <p className="font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Penyimpanan Mode Offline
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Total teks, tafsir, dan audio murottal tersimpan
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-teal-600/15 px-3 py-1 font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
          {formatBytes(totalCategoryBytes)}
        </span>
      </div>

      {/* KARTU 1: Teks Al-Qur'an Offline */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              1. Teks Al-Qur&apos;an Offline
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Arab, Latin, Terjemahan ID &amp; 604 halaman Mushaf.
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 sepia:bg-[#f4ecd8] dark:bg-white/[0.06] dark:text-slate-300">
            {formatBytes(stats?.textBytes ?? 0)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2.5 text-center text-[11px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
          <div>
            <p className="font-mono text-sm font-bold text-slate-900 dark:text-[#f1f0ea]">
              {stats ? `${stats.surahs}/114` : "—"}
            </p>
            <p className="text-slate-500 dark:text-slate-400">Surat</p>
          </div>
          <div>
            <p className="font-mono text-sm font-bold text-slate-900 dark:text-[#f1f0ea]">
              {stats ? `${stats.mushafPages}/604` : "—"}
            </p>
            <p className="text-slate-500 dark:text-slate-400">Halaman</p>
          </div>
        </div>

        {task === "quran" && progress.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span>Mengunduh teks Al-Qur&apos;an...</span>
              <span className="font-mono font-semibold">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {task === "quran" ? (
          <button
            type="button"
            onClick={handleCancel}
            className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
          >
            Jeda / Batal Unduhan
          </button>
        ) : (
          <button
            type="button"
            disabled={task !== "none"}
            onClick={handleDownloadQuran}
            className="w-full rounded-xl bg-teal-600 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            {quranComplete
              ? "Teks Al-Qur'an Lengkap 100%"
              : missingPages > 0 && stats && stats.surahs >= 114
              ? `Coba Lagi ${missingPages} Halaman Tersisa`
              : stats && (stats.surahs > 0 || stats.mushafPages > 0)
              ? "Lanjutkan Unduh Teks Al-Qur'an"
              : "Unduh Teks Al-Qur'an (±6 MB)"}
          </button>
        )}

        {textNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {textNote}
          </p>
        )}

        {failedPages.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
            <p className="font-semibold">
              {failedPages.length} halaman gagal diunduh (rate-limit/timeout):
            </p>
            <p className="mt-0.5 font-mono text-[10.5px]">
              Hal.{" "}
              {failedPages
                .slice(0, 12)
                .map((f) => f.id)
                .join(", ")}
              {failedPages.length > 12
                ? ` (+${failedPages.length - 12} lainnya)`
                : ""}
            </p>
          </div>
        )}
      </section>

      {/* KARTU 2: Tafsir Al-Qur'an (Kemenag ID) */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              2. Tafsir Al-Qur&apos;an (Kemenag ID)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tafsir resmi Bahasa Indonesia untuk 114 surat.
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 sepia:bg-[#f4ecd8] dark:bg-white/[0.06] dark:text-slate-300">
            {formatBytes(stats?.tafsirBytes ?? 0)}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-stone-200/70 bg-stone-50/70 px-3 py-2 text-xs sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
          <span className="text-slate-600 dark:text-slate-300">
            Progres Tafsir ID
          </span>
          <span className="font-mono font-bold text-slate-900 dark:text-[#f1f0ea]">
            {stats ? `${stats.tafsirKemenag}/114 surat` : "—"}
          </span>
        </div>

        {task === "tafsir" && progress.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span>Mengunduh Tafsir Kemenag...</span>
              <span className="font-mono font-semibold">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {task === "tafsir" ? (
          <button
            type="button"
            onClick={handleCancel}
            className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
          >
            Jeda / Batal Unduhan
          </button>
        ) : (
          <button
            type="button"
            disabled={task !== "none"}
            onClick={handleDownloadTafsir}
            className="w-full rounded-xl border border-teal-600/40 bg-teal-600/10 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-600/20 disabled:opacity-50 dark:text-teal-300"
          >
            {tafsirComplete
              ? "Tafsir Kemenag ID Lengkap 100%"
              : stats && stats.tafsirKemenag > 0
              ? `Lanjutkan Tafsir (${114 - stats.tafsirKemenag} surat tersisa)`
              : "Unduh Tafsir Kemenag ID (±4 MB)"}
          </button>
        )}

        {tafsirNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {tafsirNote}
          </p>
        )}
      </section>

      {/* KARTU 3: Audio Murottal Offline */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              3. Audio Murottal Offline
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simpan MP3 di dalam aplikasi (13 qori&apos; CORS-terverifikasi).
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-700 sepia:bg-[#f4ecd8] dark:bg-white/[0.06] dark:text-teal-300">
            {formatBytes(stats?.audioBytes ?? 0)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CustomPicker
            value={selectedQori}
            onChange={(id) => setSelectedQori(id as QariKey)}
            groups={OFFLINE_QARI_GROUPS}
            ariaLabel="Pilih Qori untuk unduhan offline"
            title="Pilih Qori' Offline"
          />
          <CustomPicker
            value={selectedSurah}
            onChange={setSelectedSurah}
            groups={surahPickerGroups}
            ariaLabel="Pilih Surat untuk unduhan audio"
            title="Pilih Surat"
          />
        </div>

        {(task === "audio" || task === "juz30") && progress.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                {task === "juz30"
                  ? "Mengunduh Paket Juz 30..."
                  : "Mengunduh audio surat..."}
              </span>
              <span className="font-mono font-semibold">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {task === "audio" || task === "juz30" ? (
          <button
            type="button"
            onClick={handleCancel}
            className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
          >
            Batal Unduhan Audio
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={task !== "none"}
              onClick={handleDownloadSingleAudio}
              className="rounded-xl bg-teal-600 px-2 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
            >
              Simpan Surat{" "}
              {singleAudioEst
                ? `(${formatBytes(
                    singleAudioEst.bytes,
                    singleAudioEst.exact ? "" : "±"
                  )})`
                : ""}
            </button>
            <button
              type="button"
              disabled={task !== "none"}
              onClick={() => setConfirmJuz30(true)}
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-2 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
            >
              Paket Juz 30 (±25 MB)
            </button>
          </div>
        )}

        {audioNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {audioNote}
          </p>
        )}

        {savedAudios.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Audio Tersimpan ({savedAudios.length} surat)
            </p>
            <div className="max-h-56 divide-y divide-stone-200/70 overflow-y-auto rounded-xl border border-stone-200/70 bg-stone-50/50 sepia:divide-[#d8cbb0] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/60 dark:divide-white/[0.06] dark:border-white/[0.06] dark:bg-[#111315]">
              {savedAudios.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800 dark:text-[#f1f0ea]">
                      {item.surahNumber}. {item.surahName}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {item.qoriName}
                      </span>
                      <span className="shrink-0 rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                        {formatBytes(item.sizeBytes)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePlayOfflineAudio(item)}
                      className="rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-teal-700"
                    >
                      {playingKey === item.key ? "Jeda" : "Putar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAudioItem(item)}
                      aria-label={`Hapus audio ${item.surahName}`}
                      className="rounded-lg border border-rose-500/30 px-2 py-1 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/10"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ZONA TERPISAH: Kelola & Hapus Data */}
      <section className={`${CARD_CLASS} space-y-2.5`}>
        <h2 className="text-sm font-bold text-rose-600 dark:text-rose-400">
          Kelola &amp; Hapus Data Offline
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Hapus kategori tertentu untuk menghemat ruang penyimpanan HP.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={task !== "none"}
            onClick={() => setConfirmDelete("text")}
            className="rounded-xl border border-stone-200 py-2 text-xs font-semibold text-slate-700 hover:border-rose-500/40 hover:text-rose-600 disabled:opacity-50 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-rose-400"
          >
            Hapus Teks
          </button>
          <button
            type="button"
            disabled={task !== "none"}
            onClick={() => setConfirmDelete("tafsir")}
            className="rounded-xl border border-stone-200 py-2 text-xs font-semibold text-slate-700 hover:border-rose-500/40 hover:text-rose-600 disabled:opacity-50 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-rose-400"
          >
            Hapus Tafsir
          </button>
          <button
            type="button"
            disabled={task !== "none"}
            onClick={() => setConfirmDelete("audio")}
            className="rounded-xl border border-stone-200 py-2 text-xs font-semibold text-slate-700 hover:border-rose-500/40 hover:text-rose-600 disabled:opacity-50 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-rose-400"
          >
            Hapus Audio
          </button>
          <button
            type="button"
            disabled={task !== "none"}
            onClick={() => setConfirmDelete("all")}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
          >
            Hapus Semua
          </button>
        </div>
      </section>

      {/* Dialog Konfirmasi Unduh Paket Juz 30 */}
      {confirmJuz30 && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmJuz30(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <h3 className="text-sm font-bold">Unduh Paket Juz 30?</h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Akan mengunduh 37 surat (An-Naba&apos; – An-Nas) untuk qori&apos;
              terpilih ke penyimpanan offline dalam aplikasi. Perkiraan ukuran:{" "}
              <strong>±20–30 MB</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmJuz30(false)}
                className="rounded-lg border border-stone-200 px-3.5 py-1.5 text-xs font-semibold dark:border-white/[0.08]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDownloadJuz30}
                className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Unduh Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hapus Data */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDelete(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
          >
            <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
              Konfirmasi Hapus Data
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {confirmDelete === "text"
                ? "Hapus seluruh teks Al-Qur'an & halaman Mushaf offline?"
                : confirmDelete === "tafsir"
                ? "Hapus seluruh data Tafsir Kemenag offline?"
                : confirmDelete === "audio"
                ? "Hapus seluruh audio murottal offline yang tersimpan?"
                : "Hapus SEMUA data offline (teks, tafsir, dan audio murottal)?"}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-stone-200 px-3.5 py-1.5 text-xs font-semibold dark:border-white/[0.08]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
