"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMushafPage } from "@/lib/mushaf";
import {
  getOfflineKeys,
  getOfflineStats,
  idbClearAll,
  type OfflineStats,
} from "@/lib/offlineDb";
import { getSurahDetail } from "@/lib/quran";
import { fetchSurahTafsir } from "@/lib/tafsir";

type DownloadTask = "none" | "quran" | "tafsir";

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function OfflineManagerCard() {
  const [stats, setStats] = useState<OfflineStats | null>(null);
  const [task, setTask] = useState<DownloadTask>("none");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const refreshStats = useCallback(async () => {
    const next = await getOfflineStats();
    setStats(next);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void refreshStats(), 0);
    return () => window.clearTimeout(t);
  }, [refreshStats]);

  const handleDownloadQuran = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("quran");
    setStatusNote("Menyiapkan unduhan teks Al-Qur'an (114 surat + 604 halaman)...");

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
        setStatusNote("Seluruh teks Al-Qur'an sudah tersedia untuk offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total });

      // Unduh bertahap 4 item sekaligus agar sopan ke server publik
      const batchRun = async <T,>(
        items: T[],
        worker: (item: T) => Promise<void>
      ) => {
        for (let i = 0; i < items.length; i += 4) {
          if (cancelRef.current) return false;
          const chunk = items.slice(i, i + 4);
          await Promise.allSettled(chunk.map(worker));
          done += chunk.length;
          setProgress({ done: Math.min(done, total), total });
          await new Promise((r) => window.setTimeout(r, 120));
        }
        return true;
      };

      const okSurahs = await batchRun(surahQueue, async (n) => {
        await getSurahDetail(n);
      });
      if (!okSurahs) {
        setStatusNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
        await refreshStats();
        setTask("none");
        return;
      }

      const okPages = await batchRun(pageQueue, async (p) => {
        await fetchMushafPage(p);
      });

      await refreshStats();
      setStatusNote(
        okPages
          ? "Selesai! Seluruh teks Al-Qur'an siap dibaca offline."
          : "Unduhan dijeda. Klik Lanjutkan kapan saja."
      );
    } catch {
      setStatusNote("Sebagian data gagal diunduh. Periksa koneksi & coba lagi.");
    } finally {
      setTask("none");
    }
  };

  const handleDownloadTafsir = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("tafsir");
    setStatusNote("Menyiapkan unduhan Tafsir Kemenag RI (114 surat)...");

    try {
      const existing = new Set(
        (await getOfflineKeys("tafsirKemenag")).map((k) => Number(k))
      );
      const queue = Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (n) => !existing.has(n)
      );

      if (queue.length === 0) {
        setStatusNote("Seluruh Tafsir Kemenag RI sudah tersimpan offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total: queue.length });

      for (let i = 0; i < queue.length; i += 3) {
        if (cancelRef.current) {
          setStatusNote("Unduhan tafsir dijeda. Klik Lanjutkan kapan saja.");
          await refreshStats();
          setTask("none");
          return;
        }
        const chunk = queue.slice(i, i + 3);
        await Promise.allSettled(
          chunk.map((n) => fetchSurahTafsir(n, "kemenag-id"))
        );
        done += chunk.length;
        setProgress({ done: Math.min(done, queue.length), total: queue.length });
        await new Promise((r) => window.setTimeout(r, 150));
      }

      await refreshStats();
      setStatusNote("Selesai! Tafsir Kemenag RI siap dibaca offline.");
    } catch {
      setStatusNote("Sebagian tafsir gagal diunduh. Coba lanjutkan saat online.");
    } finally {
      setTask("none");
    }
  };

  const handleCancel = () => {
    cancelRef.current = true;
  };

  const handleClear = async () => {
    if (task !== "none") return;
    await idbClearAll();
    await refreshStats();
    setProgress({ done: 0, total: 0 });
    setStatusNote("Data offline telah dibersihkan.");
  };

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const quranComplete =
    stats !== null && stats.surahs >= 114 && stats.mushafPages >= 604;
  const tafsirComplete = stats !== null && stats.tafsirKemenag >= 114;

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
          Mode Offline
        </h2>
        <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
          {formatBytes(stats?.estimatedBytes ?? null)}
        </span>
      </div>

      {/* Ringkasan data tersimpan */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2.5 text-center text-[11px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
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
        <div>
          <p className="font-mono text-sm font-bold text-slate-900 dark:text-[#f1f0ea]">
            {stats ? `${stats.tafsirKemenag}/114` : "—"}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Tafsir ID</p>
        </div>
      </div>

      {/* Progress bar aktif */}
      {task !== "none" && progress.total > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              {task === "quran"
                ? "Mengunduh teks Al-Qur'an..."
                : "Mengunduh Tafsir Kemenag..."}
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

      {/* Tombol aksi opt-in */}
      <div className="mt-3 flex flex-col gap-2">
        {task !== "none" ? (
          <button
            type="button"
            onClick={handleCancel}
            className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
          >
            Batal / Jeda Unduhan
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleDownloadQuran}
              className="w-full rounded-xl bg-teal-600 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              {quranComplete
                ? "Al-Qur'an (Teks) Lengkap Offline"
                : stats && (stats.surahs > 0 || stats.mushafPages > 0)
                ? "Lanjutkan Unduh Al-Qur'an (Teks)"
                : "Unduh Al-Qur'an (Teks) untuk Offline"}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadTafsir}
                className="rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-200"
              >
                {tafsirComplete
                  ? "Tafsir ID Lengkap"
                  : stats && stats.tafsirKemenag > 0
                  ? "Lanjutkan Tafsir ID"
                  : "Unduh Tafsir ID (~4 MB)"}
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="rounded-xl border border-rose-500/30 bg-rose-500/5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
              >
                Hapus Data Offline
              </button>
            </div>
          </>
        )}
      </div>

      {statusNote && (
        <p className="mt-2.5 text-[11px] text-teal-700 dark:text-teal-300">
          {statusNote}
        </p>
      )}

      <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Streaming audio qori&apos;, tafsir sumber luar (EN/AR), dan pencarian
        kota baru tetap memerlukan koneksi internet.
      </p>
    </section>
  );
}
