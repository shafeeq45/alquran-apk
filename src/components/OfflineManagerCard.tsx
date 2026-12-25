"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { JUZ_LIST } from "@/lib/juz";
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
  idbClearStore,
  requestPersistentStorage,
  type OfflineStats,
} from "@/lib/offlineDb";
import { type QariKey } from "@/lib/quran";
import { getOfficialSurahName, SURAH_NAMES_ID } from "@/lib/surahNames";
import { fetchSurahTafsir } from "@/lib/tafsir";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";

type DownloadTask = "none" | "tafsir" | "audio" | "juz30";
type DeleteScope = "tafsir" | "audio" | "all";
type TafsirScope = "all" | "juz" | "surah";

const CARD_CLASS =
  "rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]";

const TAB_ON =
  "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300";
const TAB_OFF =
  "border-stone-200 bg-stone-50 text-slate-600 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-300";

function formatBytes(bytes: number | null, prefix = ""): string {
  if (bytes === null || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${prefix}${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${prefix}${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function fetchWithRetry(
  fn: () => Promise<unknown>,
  maxRetries = 2
): Promise<boolean> {
  const delays = [600, 1400];
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await fn();
      return true;
    } catch {
      if (attempt < maxRetries) {
        await new Promise((r) => window.setTimeout(r, delays[attempt] ?? 1500));
      }
    }
  }
  return false;
}

const SURAH_OPTIONS = Array.from({ length: 114 }, (_, i) => ({
  id: String(i + 1),
  label: `${i + 1}. ${SURAH_NAMES_ID[i + 1] ?? `Surat ${i + 1}`}`,
}));

const JUZ_OPTIONS = JUZ_LIST.map((j) => ({
  id: String(j.juz),
  label: `Juz ${j.juz} (${j.startSurahName} – ${j.endSurahName})`,
}));

export default function OfflineManagerCard() {
  const [stats, setStats] = useState<OfflineStats | null>(null);
  const [savedAudios, setSavedAudios] = useState<OfflineAudioMeta[]>([]);
  const [bundleReadyCount, setBundleReadyCount] = useState<number>(4);
  const [task, setTask] = useState<DownloadTask>("none");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [tafsirNote, setTafsirNote] = useState<string | null>(null);
  const [audioNote, setAudioNote] = useState<string | null>(null);

  const [tafsirScope, setTafsirScope] = useState<TafsirScope>("all");
  const [tafsirJuz, setTafsirJuz] = useState("30");
  const [tafsirSurah, setTafsirSurah] = useState("1");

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

    if (typeof window !== "undefined" && "caches" in window) {
      try {
        const cache = await window.caches.open("bilalquran-data-v1");
        const keys = await cache.keys();
        setBundleReadyCount(keys.length);
      } catch {
        setBundleReadyCount(4);
      }
    }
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

  // Hitung jumlah surat offline per qori' untuk ditampilkan di CustomPicker
  const savedCountByQori = useMemo(() => {
    const map = new Map<QariKey, number>();
    for (const item of savedAudios) {
      map.set(item.qoriId, (map.get(item.qoriId) ?? 0) + 1);
    }
    return map;
  }, [savedAudios]);

  const offlineQariGroups = useMemo<CustomPickerGroup[]>(
    () => [
      {
        label: "Per Surat & Per Ayat",
        accent: "emerald",
        options: OFFLINE_DOWNLOADABLE_QARIS.filter((q) => q.hasPerAyat).map(
          (q) => {
            const count = savedCountByQori.get(q.id) ?? 0;
            return {
              id: q.id,
              label: q.name,
              offlineStatus: "downloadable",
              offlineMeta: count > 0 ? `${count} surat` : undefined,
            };
          }
        ),
      },
      {
        label: "Surat Penuh Saja",
        accent: "amber",
        options: OFFLINE_DOWNLOADABLE_QARIS.filter((q) => !q.hasPerAyat).map(
          (q) => {
            const count = savedCountByQori.get(q.id) ?? 0;
            return {
              id: q.id,
              label: q.name,
              badge: "Full",
              offlineStatus: "downloadable",
              offlineMeta: count > 0 ? `${count} surat` : undefined,
            };
          }
        ),
      },
    ],
    [savedCountByQori]
  );

  const surahPickerGroups = useMemo<CustomPickerGroup[]>(
    () => [{ label: "Pilih Surat", accent: "sky", options: SURAH_OPTIONS }],
    []
  );
  const juzPickerGroups = useMemo<CustomPickerGroup[]>(
    () => [{ label: "Pilih Juz (1–30)", accent: "emerald", options: JUZ_OPTIONS }],
    []
  );

  const tafsirEstBytes = useMemo(() => {
    if (tafsirScope === "all") return 4_100_000;
    if (tafsirScope === "juz") {
      const j = JUZ_LIST.find((x) => String(x.juz) === tafsirJuz);
      const count = j ? Math.max(1, j.endSurah - j.startSurah + 1) : 4;
      return count * 36_000;
    }
    return 36_000;
  }, [tafsirScope, tafsirJuz]);

  // 1. Unduh Audio Murottal (1 surat)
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

  // 1b. Unduh Paket Juz 30 (78–114)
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
      await new Promise((r) => window.setTimeout(r, 140));
    }

    await refreshAll();
    setAudioNote(
      failed === 0
        ? "Paket Juz 30 (37 surat) lengkap tersimpan offline!"
        : `Paket Juz 30 selesai (${failed} surat gagal, coba ulangi).`
    );
    setTask("none");
  };

  // 2. Unduh Tafsir Kemenag (Per Surat / Per Juz / Semua 114)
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

      let targetList: number[] = [];
      if (tafsirScope === "all") {
        targetList = Array.from({ length: 114 }, (_, i) => i + 1);
      } else if (tafsirScope === "juz") {
        const jMeta = JUZ_LIST.find((j) => String(j.juz) === tafsirJuz);
        if (jMeta) {
          for (let s = jMeta.startSurah; s <= jMeta.endSurah; s++) {
            targetList.push(s);
          }
        }
      } else {
        targetList = [Number(tafsirSurah) || 1];
      }

      const queue = targetList.filter((n) => !existing.has(n));
      if (queue.length === 0) {
        setTafsirNote("Tafsir untuk cakupan ini sudah tersimpan offline.");
        setTask("none");
        return;
      }

      let done = 0;
      setProgress({ done: 0, total: queue.length });

      for (let i = 0; i < queue.length; i += 2) {
        if (cancelRef.current) break;
        const chunk = queue.slice(i, i + 2);
        await Promise.all(
          chunk.map(async (n) => {
            await fetchWithRetry(() => fetchSurahTafsir(n, "kemenag-id"), 2);
            done += 1;
            setProgress({ done, total: queue.length });
          })
        );
        await new Promise((r) => window.setTimeout(r, 220));
      }

      await refreshAll();
      setTafsirNote(
        cancelRef.current
          ? "Unduhan tafsir dijeda."
          : `Berhasil menyimpan ${done} surat Tafsir Kemenag offline!`
      );
    } catch {
      await refreshAll();
      setTafsirNote("Sebagian tafsir gagal diunduh. Coba ulangi saat online.");
    } finally {
      setTask("none");
    }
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

    if (scope === "tafsir") {
      await idbClearStore("tafsirKemenag");
      setTafsirNote("Data Tafsir Kemenag offline telah dihapus.");
    } else if (scope === "audio") {
      await clearAllOfflineAudio();
      setAudioNote("Semua audio murottal offline telah dihapus.");
    } else {
      await Promise.all([
        clearAllOfflineAudio(),
        idbClearStore("tafsirKemenag"),
      ]);
      setTafsirNote(null);
      setAudioNote("Seluruh audio & tafsir offline telah dibersihkan.");
    }
    await refreshAll();
  };

  const handleCancel = () => {
    cancelRef.current = true;
    abortRef.current?.abort();
  };

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const optionalBytes = stats ? stats.tafsirBytes + stats.audioBytes : 0;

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

      {/* Strip Status Ringkas: Teks Al-Qur'an Otomatis 1 Paket Offline */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-500/[0.08] px-4 py-3 text-xs dark:border-emerald-400/20 dark:bg-emerald-500/10">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
          <div>
            <p className="font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              Teks Al-Qur&apos;an: Siap Offline
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              114 surat &bull; 604 halaman 15 Baris Asli
              {bundleReadyCount < 4
                ? ` • Menyiapkan cache (${bundleReadyCount}/4)...`
                : ""}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-teal-600/15 px-2.5 py-1 font-mono text-[11px] font-bold text-teal-700 dark:text-teal-300">
          +{formatBytes(optionalBytes)}
        </span>
      </div>

      {/* KARTU 1: Audio Murottal Offline */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              1. Audio Murottal Offline
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simpan MP3 di dalam aplikasi (13 qori&apos; siap offline).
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
            groups={offlineQariGroups}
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

      {/* KARTU 2: Tafsir Al-Qur'an (Kemenag ID) */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              2. Tafsir Al-Qur&apos;an (Kemenag ID)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tafsir resmi Bahasa Indonesia untuk dibaca tanpa internet.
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

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "surah", label: "Per Surat" },
              { id: "juz", label: "Per Juz" },
              { id: "all", label: "Semua (114)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTafsirScope(opt.id)}
              className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                tafsirScope === opt.id ? TAB_ON : TAB_OFF
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {tafsirScope === "surah" && (
          <CustomPicker
            value={tafsirSurah}
            onChange={setTafsirSurah}
            groups={surahPickerGroups}
            ariaLabel="Pilih Surat untuk tafsir"
            title="Pilih Surat"
            compact
          />
        )}
        {tafsirScope === "juz" && (
          <CustomPicker
            value={tafsirJuz}
            onChange={setTafsirJuz}
            groups={juzPickerGroups}
            ariaLabel="Pilih Juz untuk tafsir"
            title="Pilih Juz"
            compact
          />
        )}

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
            Unduh Tafsir ID ({formatBytes(tafsirEstBytes, "±")})
          </button>
        )}

        {tafsirNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {tafsirNote}
          </p>
        )}
      </section>

      {/* ZONA TERPISAH: Kelola & Hapus Data (Audio & Tafsir saja) */}
      <section className={`${CARD_CLASS} space-y-2.5`}>
        <h2 className="text-sm font-bold text-rose-600 dark:text-rose-400">
          Kelola &amp; Hapus Unduhan
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Menghapus audio/tafsir tidak menghapus paket teks Al-Qur&apos;an bawaan.
        </p>
        <div className="grid grid-cols-3 gap-2">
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
            onClick={() => setConfirmDelete("tafsir")}
            className="rounded-xl border border-stone-200 py-2 text-xs font-semibold text-slate-700 hover:border-rose-500/40 hover:text-rose-600 disabled:opacity-50 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-rose-400"
          >
            Hapus Tafsir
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
              Konfirmasi Hapus Unduhan
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {confirmDelete === "tafsir"
                ? "Hapus seluruh data Tafsir Kemenag offline?"
                : confirmDelete === "audio"
                ? "Hapus seluruh audio murottal offline yang tersimpan?"
                : "Hapus SEMUA audio murottal & tafsir offline yang diunduh?"}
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
