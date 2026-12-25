"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchMushafPage } from "@/lib/mushaf";
import {
  clearAllOfflineAudio,
  deleteOfflineAudio,
  downloadAndSaveOfflineAudio,
  getOfflineAudio,
  listOfflineAudioMeta,
  OFFLINE_DOWNLOADABLE_QARIS,
  type OfflineAudioMeta,
} from "@/lib/offlineAudio";
import {
  getOfflineKeys,
  getOfflineStats,
  idbClearAll,
  requestPersistentStorage,
  type OfflineStats,
} from "@/lib/offlineDb";
import { getSurahDetail, type QariKey } from "@/lib/quran";
import { getOfficialSurahName, SURAH_NAMES_ID } from "@/lib/surahNames";
import { fetchSurahTafsir } from "@/lib/tafsir";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";

type DownloadTask = "none" | "quran" | "tafsir" | "audio" | "juz30";

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function fetchWithRetry(
  fn: () => Promise<unknown>,
  maxRetries = 3
): Promise<boolean> {
  const delays = [450, 1100, 2200];
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await fn();
      return true;
    } catch {
      if (attempt < maxRetries) {
        await new Promise((r) => window.setTimeout(r, delays[attempt] ?? 2000));
      }
    }
  }
  return false;
}

const SURAH_OPTIONS = Array.from({ length: 114 }, (_, i) => ({
  id: String(i + 1),
  label: `${i + 1}. ${SURAH_NAMES_ID[i + 1] ?? `Surat ${i + 1}`}`,
}));

const OFFLINE_QARI_GROUPS: CustomPickerGroup[] = [
  {
    label: "Siap Unduh Offline (CORS Terverifikasi)",
    accent: "emerald",
    options: OFFLINE_DOWNLOADABLE_QARIS.map((q) => ({
      id: q.id,
      label: q.name,
      badge: q.hasPerAyat ? undefined : "Full",
    })),
  },
];

export default function OfflineManagerCard() {
  const [stats, setStats] = useState<OfflineStats | null>(null);
  const [savedAudios, setSavedAudios] = useState<OfflineAudioMeta[]>([]);
  const [task, setTask] = useState<DownloadTask>("none");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [audioNote, setAudioNote] = useState<string | null>(null);
  const [selectedQori, setSelectedQori] = useState<QariKey>("mp3-maher");
  const [selectedSurah, setSelectedSurah] = useState("1");
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [playingMeta, setPlayingMeta] = useState<OfflineAudioMeta | null>(null);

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

  const surahPickerGroups = useMemo<CustomPickerGroup[]>(
    () => [{ label: "Pilih Surat", accent: "sky", options: SURAH_OPTIONS }],
    []
  );

  const handleDownloadQuran = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("quran");
    setStatusNote("Memeriksa & menyiapkan unduhan teks Al-Qur'an...");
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
        setStatusNote("Selesai! Seluruh teks Al-Qur'an (114 surat & 604 halaman) siap offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total });

      // Concurrency rendah (2) + retry backoff agar tidak kena 429 rate-limit
      const runQueue = async (
        items: number[],
        worker: (id: number) => Promise<unknown>
      ) => {
        for (let i = 0; i < items.length; i += 2) {
          if (cancelRef.current) return false;
          const chunk = items.slice(i, i + 2);
          await Promise.all(
            chunk.map(async (id) => {
              await fetchWithRetry(() => worker(id), 3);
              done += 1;
              setProgress({ done: Math.min(done, total), total });
            })
          );
          await new Promise((r) => window.setTimeout(r, 180));
        }
        return true;
      };

      const okSurah = await runQueue(surahQueue, (n) => getSurahDetail(n));
      if (!okSurah) {
        await refreshAll();
        setStatusNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
        setTask("none");
        return;
      }

      const okPage = await runQueue(pageQueue, (p) => fetchMushafPage(p));
      const [afterSurahs, afterPages] = await Promise.all([
        getOfflineKeys("surahs"),
        getOfflineKeys("mushafPages"),
      ]);
      await refreshAll();

      const missingSurahs = Math.max(0, 114 - afterSurahs.length);
      const missingPages = Math.max(0, 604 - afterPages.length);

      if (!okPage) {
        setStatusNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
      } else if (missingSurahs === 0 && missingPages === 0) {
        setStatusNote(
          "Selesai! Seluruh teks Al-Qur'an (114 surat & 604 halaman) siap dibaca offline."
        );
      } else {
        setStatusNote(
          `Belum lengkap: tersisa ${missingSurahs} surat & ${missingPages} halaman. Klik tombol untuk mencoba lagi.`
        );
      }
    } catch {
      await refreshAll();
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
    await requestPersistentStorage();

    try {
      const existing = new Set(
        (await getOfflineKeys("tafsirKemenag")).map((k) => Number(k))
      );
      const queue = Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (n) => !existing.has(n)
      );

      if (queue.length === 0) {
        setStatusNote("Selesai! Seluruh 114 Tafsir Kemenag RI tersimpan offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total: queue.length });

      for (let i = 0; i < queue.length; i += 2) {
        if (cancelRef.current) {
          await refreshAll();
          setStatusNote("Unduhan tafsir dijeda. Klik Lanjutkan kapan saja.");
          setTask("none");
          return;
        }
        const chunk = queue.slice(i, i + 2);
        await Promise.all(
          chunk.map(async (n) => {
            await fetchWithRetry(() => fetchSurahTafsir(n, "kemenag-id"), 2);
            done += 1;
            setProgress({
              done: Math.min(done, queue.length),
              total: queue.length,
            });
          })
        );
        await new Promise((r) => window.setTimeout(r, 180));
      }

      const afterKeys = await getOfflineKeys("tafsirKemenag");
      await refreshAll();
      const missing = Math.max(0, 114 - afterKeys.length);
      if (missing === 0) {
        setStatusNote("Selesai! Seluruh 114 Tafsir Kemenag RI siap offline.");
      } else {
        setStatusNote(
          `Belum lengkap: tersisa ${missing} surat tafsir. Klik Coba Lagi saat koneksi stabil.`
        );
      }
    } catch {
      await refreshAll();
      setStatusNote("Sebagian tafsir gagal diunduh. Coba lanjutkan saat online.");
    } finally {
      setTask("none");
    }
  };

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

  const handleDownloadJuz30 = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("juz30");
    const juz30 = Array.from({ length: 37 }, (_, i) => 78 + i); // 78..114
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
      await new Promise((r) => window.setTimeout(r, 120));
    }

    await refreshAll();
    setAudioNote(
      failed === 0
        ? "Paket Juz 30 lengkap tersimpan offline!"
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

    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
    }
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

  const handleDeleteAudio = async (meta: OfflineAudioMeta) => {
    if (playingKey === meta.key && audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
    }
    await deleteOfflineAudio(meta.qoriId, meta.surahNumber);
    await refreshAll();
  };

  const handleClearAllAudio = async () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
    }
    await clearAllOfflineAudio();
    await refreshAll();
    setAudioNote("Semua audio murottal offline telah dihapus.");
  };

  const handleCancel = () => {
    cancelRef.current = true;
    abortRef.current?.abort();
  };

  const handleClearAll = async () => {
    if (task !== "none") return;
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
    }
    await idbClearAll();
    await refreshAll();
    setProgress({ done: 0, total: 0 });
    setStatusNote("Seluruh data offline telah dibersihkan.");
    setAudioNote(null);
  };

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const missingPages = stats ? Math.max(0, 604 - stats.mushafPages) : 0;
  const missingSurahs = stats ? Math.max(0, 114 - stats.surahs) : 0;
  const quranComplete =
    stats !== null && missingSurahs === 0 && missingPages === 0;
  const tafsirComplete = stats !== null && stats.tafsirKemenag >= 114;

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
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

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
          Mode Offline &amp; Audio Murottal
        </h2>
        <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
          {formatBytes(stats?.estimatedBytes ?? null)}
        </span>
      </div>

      {/* Ringkasan teks & audio */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2.5 text-center text-[10.5px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
        <div>
          <p className="font-mono text-xs font-bold text-slate-900 dark:text-[#f1f0ea]">
            {stats ? `${stats.surahs}/114` : "—"}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Surat</p>
        </div>
        <div>
          <p className="font-mono text-xs font-bold text-slate-900 dark:text-[#f1f0ea]">
            {stats ? `${stats.mushafPages}/604` : "—"}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Halaman</p>
        </div>
        <div>
          <p className="font-mono text-xs font-bold text-slate-900 dark:text-[#f1f0ea]">
            {stats ? `${stats.tafsirKemenag}/114` : "—"}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Tafsir ID</p>
        </div>
        <div>
          <p className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
            {stats ? `${stats.offlineAudioCount}` : "—"}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Audio</p>
        </div>
      </div>

      {/* Progress bar aktif */}
      {task !== "none" && progress.total > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              {task === "quran"
                ? "Mengunduh teks Al-Qur'an..."
                : task === "tafsir"
                ? "Mengunduh Tafsir Kemenag..."
                : task === "juz30"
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

      {/* Aksi teks offline */}
      <div className="flex flex-col gap-2">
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
                ? "Al-Qur'an (Teks) Lengkap 100%"
                : missingPages > 0 && stats && stats.surahs >= 114
                ? `Coba Lagi ${missingPages} Halaman Tersisa`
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
                  ? `Lanjutkan Tafsir (${114 - stats.tafsirKemenag})`
                  : "Unduh Tafsir ID (~4 MB)"}
              </button>

              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-xl border border-rose-500/30 bg-rose-500/5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
              >
                Hapus Semua Data
              </button>
            </div>
          </>
        )}
      </div>

      {statusNote && (
        <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
          {statusNote}
        </p>
      )}

      {/* Audio Murottal Offline */}
      <div className="space-y-2.5 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
        <p className="text-xs font-bold text-slate-800 sepia:text-[#2b241c] dark:text-slate-200">
          Unduh Audio Murottal Offline (Dalam Aplikasi)
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CustomPicker
            value={selectedQori}
            onChange={(id) => setSelectedQori(id as QariKey)}
            groups={OFFLINE_QARI_GROUPS}
            ariaLabel="Pilih Qori untuk unduhan offline"
            title="Qori' Offline (CORS)"
          />
          <CustomPicker
            value={selectedSurah}
            onChange={setSelectedSurah}
            groups={surahPickerGroups}
            ariaLabel="Pilih Surat untuk unduhan audio"
            title="Pilih Surat"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={task !== "none"}
            onClick={handleDownloadSingleAudio}
            className="rounded-xl border border-teal-600/40 bg-teal-600/10 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-600/20 disabled:opacity-50 dark:text-teal-300"
          >
            Simpan Surat Ini
          </button>
          <button
            type="button"
            disabled={task !== "none"}
            onClick={handleDownloadJuz30}
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            Unduh Paket Juz 30
          </button>
        </div>

        {audioNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {audioNote}
          </p>
        )}

        {savedAudios.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Tersimpan ({savedAudios.length} surat)
              </span>
              <button
                type="button"
                onClick={handleClearAllAudio}
                className="text-rose-500 hover:underline"
              >
                Hapus Semua Audio
              </button>
            </div>
            <div className="max-h-48 divide-y divide-stone-200/70 overflow-y-auto rounded-xl border border-stone-200/70 bg-stone-50/50 sepia:divide-[#d8cbb0] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/60 dark:divide-white/[0.06] dark:border-white/[0.06] dark:bg-[#111315]">
              {savedAudios.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800 dark:text-[#f1f0ea]">
                      {item.surahNumber}. {item.surahName}
                    </p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {item.qoriName} &bull; {formatBytes(item.sizeBytes)}
                    </p>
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
                      onClick={() => handleDeleteAudio(item)}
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
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Teks Al-Qur&apos;an, Tafsir Kemenag RI, dan audio murottal yang sudah
        diunduh dapat dibuka 100% tanpa internet. Streaming qori&apos; equran.id
        (belum mendukung CORS unduhan browser), tafsir EN/AR, dan pencarian kota
        baru tetap memerlukan koneksi.
      </p>
    </section>
  );
}
