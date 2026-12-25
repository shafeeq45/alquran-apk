"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { JUZ_LIST } from "@/lib/juz";
import {
  downloadAllMushafPagesBulk,
  fetchMushafPage,
  JUZ_START_PAGES,
} from "@/lib/mushaf";
import { fetchMushaf15Page } from "@/lib/mushafLines";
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
type TextScope = "all" | "juz" | "surah" | "page";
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

function parsePageRange(raw: string): number[] {
  const trimmed = raw.trim();
  const range = trimmed.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  if (range) {
    const a = Math.max(1, Math.min(604, Number(range[1])));
    const b = Math.max(1, Math.min(604, Number(range[2])));
    const start = Math.min(a, b);
    const end = Math.max(a, b);
    const out: number[] = [];
    for (let p = start; p <= end; p++) out.push(p);
    return out;
  }
  const single = Number(trimmed);
  if (Number.isInteger(single) && single >= 1 && single <= 604) {
    return [single];
  }
  return [];
}

async function fetchWithRetry(
  fn: () => Promise<unknown>,
  maxRetries = 3
): Promise<boolean> {
  const delays = [600, 1400, 2800];
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await fn();
      return true;
    } catch {
      if (attempt < maxRetries) {
        await new Promise((r) => window.setTimeout(r, delays[attempt] ?? 2500));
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
  const [tafsirNote, setTafsirNote] = useState<string | null>(null);
  const [audioNote, setAudioNote] = useState<string | null>(null);

  // Cakupan granular Teks Al-Qur'an
  const [textScope, setTextScope] = useState<TextScope>("all");
  const [textJuz, setTextJuz] = useState("30");
  const [textSurah, setTextSurah] = useState("1");
  const [textPageRange, setTextPageRange] = useState("1-20");
  const [include15Lines, setInclude15Lines] = useState(true);

  // Cakupan granular Tafsir ID
  const [tafsirScope, setTafsirScope] = useState<TafsirScope>("all");
  const [tafsirJuz, setTafsirJuz] = useState("30");
  const [tafsirSurah, setTafsirSurah] = useState("1");

  // Audio Murottal Offline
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
  const juzPickerGroups = useMemo<CustomPickerGroup[]>(
    () => [{ label: "Pilih Juz (1–30)", accent: "emerald", options: JUZ_OPTIONS }],
    []
  );

  // Estimasi ukuran Teks Al-Qur'an sesuai cakupan
  const textEstBytes = useMemo(() => {
    const per15 = include15Lines ? 9_500 : 0;
    if (textScope === "all") return 5_800_000 + (include15Lines ? 5_600_000 : 0);
    if (textScope === "juz") return 20 * (5_000 + per15) + 90_000;
    if (textScope === "surah") return 30_000 + (include15Lines ? 25_000 : 0);
    const pages = parsePageRange(textPageRange);
    return Math.max(1, pages.length) * (5_000 + per15);
  }, [textScope, textPageRange, include15Lines]);

  const tafsirEstBytes = useMemo(() => {
    if (tafsirScope === "all") return 4_100_000;
    if (tafsirScope === "juz") {
      const j = JUZ_LIST.find((x) => String(x.juz) === tafsirJuz);
      const count = j ? Math.max(1, j.endSurah - j.startSurah + 1) : 4;
      return count * 36_000;
    }
    return 36_000;
  }, [tafsirScope, tafsirJuz]);

  // 1. Unduh Teks Al-Qur'an (Granular atau Bulk 604 halaman tunggal anti-429)
  const handleDownloadText = async () => {
    if (task !== "none") return;
    cancelRef.current = false;
    setTask("quran");
    setTextNote("Menyiapkan unduhan teks Al-Qur'an...");
    await requestPersistentStorage();

    try {
      if (textScope === "all") {
        // Langkah 1: Unduh 604 halaman Mushaf dalam 1 request tunggal (anti-429!)
        setTextNote("Mengunduh paket lengkap 604 halaman Mushaf...");
        setProgress({ done: 5, total: 100 });
        await downloadAllMushafPagesBulk((saved, total) => {
          setProgress({
            done: 5 + Math.round((saved / total) * 35),
            total: 100,
          });
        });

        // Langkah 2: Unduh 114 surat equran.id (Arab, Latin, Terjemahan ID)
        const existingSurahs = new Set(
          (await getOfflineKeys("surahs")).map((k) => Number(k))
        );
        const surahQueue = Array.from({ length: 114 }, (_, i) => i + 1).filter(
          (n) => !existingSurahs.has(n)
        );
        if (surahQueue.length > 0) {
          setTextNote("Mengunduh teks & terjemahan 114 surat...");
          let doneS = 0;
          for (let i = 0; i < surahQueue.length; i += 3) {
            if (cancelRef.current) break;
            const chunk = surahQueue.slice(i, i + 3);
            await Promise.all(
              chunk.map(async (n) => {
                await fetchWithRetry(() => getSurahDetail(n), 2);
                doneS += 1;
              })
            );
            setProgress({
              done: 40 + Math.round((doneS / surahQueue.length) * (include15Lines ? 20 : 60)),
              total: 100,
            });
            await new Promise((r) => window.setTimeout(r, 150));
          }
        }

        // Langkah 3 (opsional): Unduh 604 halaman 15 Baris Asli (ringkas ~9 KB/hal)
        if (include15Lines && !cancelRef.current) {
          const existing15 = new Set(
            (await getOfflineKeys("mushaf15Pages")).map((k) => Number(k))
          );
          const q15 = Array.from({ length: 604 }, (_, i) => i + 1).filter(
            (p) => !existing15.has(p)
          );
          if (q15.length > 0) {
            setTextNote(`Mengunduh tata letak 15 Baris Asli (${q15.length} hal)...`);
            let done15 = 0;
            for (let i = 0; i < q15.length; i += 3) {
              if (cancelRef.current) break;
              const chunk = q15.slice(i, i + 3);
              await Promise.all(
                chunk.map(async (p) => {
                  await fetchWithRetry(() => fetchMushaf15Page(p), 2);
                  done15 += 1;
                })
              );
              setProgress({
                done: 60 + Math.round((done15 / q15.length) * 40),
                total: 100,
              });
              await new Promise((r) => window.setTimeout(r, 180));
            }
          }
        }

        const [afterS, afterP, after15] = await Promise.all([
          getOfflineKeys("surahs"),
          getOfflineKeys("mushafPages"),
          getOfflineKeys("mushaf15Pages"),
        ]);
        await refreshAll();
        if (cancelRef.current) {
          setTextNote("Unduhan dijeda. Klik Lanjutkan kapan saja.");
        } else if (afterS.length >= 114 && afterP.length >= 604) {
          setTextNote(
            include15Lines
              ? `Selesai! 114/114 surat, 604/604 halaman & ${after15.length}/604 tata letak 15 baris siap offline.`
              : "Selesai! 114/114 surat & 604/604 halaman siap dibaca offline."
          );
        } else {
          setTextNote(
            `Tersimpan ${afterS.length}/114 surat & ${afterP.length}/604 halaman. Klik Lanjutkan untuk melengkapi.`
          );
        }
      } else if (textScope === "juz") {
        const jNum = Number(textJuz) || 30;
        const jPages = JUZ_START_PAGES.find((j) => j.juz === jNum);
        const jMeta = JUZ_LIST.find((j) => j.juz === jNum);
        const pages: number[] = [];
        if (jPages) {
          for (let p = jPages.startPage; p <= jPages.endPage; p++) pages.push(p);
        }
        const surahs: number[] = [];
        if (jMeta) {
          for (let s = jMeta.startSurah; s <= jMeta.endSurah; s++) surahs.push(s);
        }
        const total = pages.length + surahs.length;
        let done = 0;
        setProgress({ done: 0, total });
        setTextNote(`Mengunduh Juz ${jNum} (${pages.length} halaman)...`);

        for (let i = 0; i < pages.length; i += 2) {
          if (cancelRef.current) break;
          const chunk = pages.slice(i, i + 2);
          await Promise.all(
            chunk.map(async (p) => {
              await fetchWithRetry(() => fetchMushafPage(p), 2);
              if (include15Lines) {
                await fetchWithRetry(() => fetchMushaf15Page(p), 2);
              }
              done += 1;
              setProgress({ done, total });
            })
          );
          await new Promise((r) => window.setTimeout(r, 250));
        }
        for (const s of surahs) {
          if (cancelRef.current) break;
          await fetchWithRetry(() => getSurahDetail(s), 2);
          done += 1;
          setProgress({ done, total });
        }
        await refreshAll();
        setTextNote(
          cancelRef.current
            ? "Unduhan Juz dijeda."
            : `Juz ${jNum} berhasil disimpan untuk offline!`
        );
      } else if (textScope === "surah") {
        const sNum = Number(textSurah) || 1;
        setProgress({ done: 30, total: 100 });
        await fetchWithRetry(() => getSurahDetail(sNum), 2);
        setProgress({ done: 100, total: 100 });
        await refreshAll();
        setTextNote(
          `${getOfficialSurahName(sNum, `Surat ${sNum}`)} berhasil disimpan offline!`
        );
      } else {
        const pages = parsePageRange(textPageRange);
        if (pages.length === 0) {
          setTextNote("Masukkan nomor halaman (mis. 128) atau rentang (mis. 1-20).");
          setTask("none");
          return;
        }
        let done = 0;
        setProgress({ done: 0, total: pages.length });
        for (let i = 0; i < pages.length; i += 2) {
          if (cancelRef.current) break;
          const chunk = pages.slice(i, i + 2);
          await Promise.all(
            chunk.map(async (p) => {
              await fetchWithRetry(() => fetchMushafPage(p), 2);
              if (include15Lines) {
                await fetchWithRetry(() => fetchMushaf15Page(p), 2);
              }
              done += 1;
              setProgress({ done, total: pages.length });
            })
          );
          await new Promise((r) => window.setTimeout(r, 250));
        }
        await refreshAll();
        setTextNote(
          cancelRef.current
            ? "Unduhan halaman dijeda."
            : `${done} halaman berhasil disimpan untuk offline!`
        );
      }
    } catch {
      await refreshAll();
      setTextNote("Gagal mengunduh sebagian data. Periksa koneksi & coba lagi.");
    } finally {
      setTask("none");
    }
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
      if (cancelRef.current) {
        setTafsirNote("Unduhan tafsir dijeda.");
      } else {
        setTafsirNote(`Berhasil menyimpan ${done} surat Tafsir Kemenag offline!`);
      }
    } catch {
      await refreshAll();
      setTafsirNote("Sebagian tafsir gagal diunduh. Coba ulangi saat online.");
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

  // 3b. Unduh Paket Juz 30 (78–114)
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
      setTextNote("Data teks Al-Qur'an offline telah dihapus.");
    } else if (scope === "tafsir") {
      await idbClearStore("tafsirKemenag");
      setTafsirNote("Data Tafsir Kemenag offline telah dihapus.");
    } else if (scope === "audio") {
      await clearAllOfflineAudio();
      setAudioNote("Semua audio murottal offline telah dihapus.");
    } else {
      await idbClearAll();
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

      {/* KARTU 1: Teks Al-Qur'an Offline (Granular) */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              1. Teks Al-Qur&apos;an Offline
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Arab, Latin, Terjemahan ID, 604 halaman &amp; 15 Baris Asli.
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 sepia:bg-[#f4ecd8] dark:bg-white/[0.06] dark:text-slate-300">
            {formatBytes(stats?.textBytes ?? 0)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-stone-200/70 bg-stone-50/70 p-2 text-center text-[10.5px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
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
            <p className="text-slate-500 dark:text-slate-400">Hal. Teks</p>
          </div>
          <div>
            <p className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
              {stats ? `${stats.mushaf15Pages}/604` : "—"}
            </p>
            <p className="text-slate-500 dark:text-slate-400">15 Baris</p>
          </div>
        </div>

        {/* Pemilih Cakupan Teks */}
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: "page", label: "Halaman" },
              { id: "juz", label: "Per Juz" },
              { id: "surah", label: "Per Surat" },
              { id: "all", label: "Semua" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTextScope(opt.id)}
              className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                textScope === opt.id ? TAB_ON : TAB_OFF
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {textScope === "page" && (
          <input
            type="text"
            value={textPageRange}
            onChange={(e) => setTextPageRange(e.target.value)}
            placeholder="Contoh: 128 atau 1-20"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium outline-none focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-[#f1f0ea]"
          />
        )}
        {textScope === "juz" && (
          <CustomPicker
            value={textJuz}
            onChange={setTextJuz}
            groups={juzPickerGroups}
            ariaLabel="Pilih Juz untuk unduhan teks"
            title="Pilih Juz"
            compact
          />
        )}
        {textScope === "surah" && (
          <CustomPicker
            value={textSurah}
            onChange={setTextSurah}
            groups={surahPickerGroups}
            ariaLabel="Pilih Surat untuk unduhan teks"
            title="Pilih Surat"
            compact
          />
        )}

        {textScope !== "surah" && (
          <label className="flex cursor-pointer items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={include15Lines}
                onChange={(e) => setInclude15Lines(e.target.checked)}
                className="h-3.5 w-3.5 accent-teal-600"
              />
              <span>Sertakan Tata Letak 15 Baris Asli</span>
            </span>
            <span className="text-[10.5px] text-slate-400">±9 KB/hal</span>
          </label>
        )}

        {task === "quran" && progress.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span>{textNote ?? "Mengunduh..."}</span>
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
            onClick={handleDownloadText}
            className="w-full rounded-xl bg-teal-600 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            Unduh Teks ({formatBytes(textEstBytes, "±")})
          </button>
        )}

        {task !== "quran" && textNote && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {textNote}
          </p>
        )}
      </section>

      {/* KARTU 2: Tafsir Al-Qur'an (Kemenag ID, Granular) */}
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

      {/* KARTU 3: Audio Murottal Offline */}
      <section className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              3. Audio Murottal Offline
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
