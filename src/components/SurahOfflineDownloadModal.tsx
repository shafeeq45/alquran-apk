"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  downloadAndSaveOfflineAudio,
  estimateAudioSizeBytes,
  getOfflineAudio,
  OFFLINE_DOWNLOADABLE_QARIS,
} from "@/lib/offlineAudio";
import { idbGet, requestPersistentStorage } from "@/lib/offlineDb";
import { getSurahDetail, type QariKey, type SurahSummary } from "@/lib/quran";
import { fetchSurahTafsir } from "@/lib/tafsir";
import CustomPicker, { type CustomPickerGroup } from "./CustomPicker";

interface SurahOfflineDownloadModalProps {
  surah: SurahSummary;
  defaultQori: QariKey;
  onClose: () => void;
  onDownloaded: () => void;
}

function formatSize(bytes: number, exact = true): string {
  const prefix = exact ? "" : "±";
  if (bytes < 1024 * 1024) {
    return `${prefix}${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${prefix}${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const QARI_GROUPS: CustomPickerGroup[] = [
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

export default function SurahOfflineDownloadModal({
  surah,
  defaultQori,
  onClose,
  onDownloaded,
}: SurahOfflineDownloadModalProps) {
  const [selectedQori, setSelectedQori] = useState<QariKey>(defaultQori);
  const [hasText, setHasText] = useState(false);
  const [hasTafsir, setHasTafsir] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);

  const [wantText, setWantText] = useState(true);
  const [wantTafsir, setWantTafsir] = useState(false);
  const [wantAudio, setWantAudio] = useState(true);

  const [audioEst, setAudioEst] = useState<{ bytes: number; exact: boolean } | null>(
    null
  );
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const textEstBytes = Math.max(8_000, surah.jumlahAyat * 700);
  const tafsirEstBytes = Math.max(12_000, surah.jumlahAyat * 1_100);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      idbGet("surahs", surah.nomor),
      idbGet("tafsirKemenag", surah.nomor),
    ]).then(([s, t]) => {
      if (cancelled) return;
      const textExists = Boolean(s);
      const tafsirExists = Boolean(t);
      setHasText(textExists);
      setHasTafsir(tafsirExists);
      setWantText(!textExists);
    });
    return () => {
      cancelled = true;
    };
  }, [surah.nomor]);

  useEffect(() => {
    let cancelled = false;
    getOfflineAudio(selectedQori, surah.nomor).then((rec) => {
      if (cancelled) return;
      const exists = Boolean(rec);
      setHasAudio(exists);
      if (exists) {
        setAudioEst({ bytes: rec!.sizeBytes, exact: true });
      } else {
        setAudioEst(null);
        estimateAudioSizeBytes(selectedQori, surah.nomor, surah.jumlahAyat).then(
          (est) => {
            if (!cancelled) setAudioEst(est);
          }
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedQori, surah.nomor, surah.jumlahAyat]);

  const totalEstimate = useMemo(() => {
    let bytes = 0;
    let exact = true;
    if (wantText && !hasText) {
      bytes += textEstBytes;
      exact = false;
    }
    if (wantTafsir && !hasTafsir) {
      bytes += tafsirEstBytes;
      exact = false;
    }
    if (wantAudio && !hasAudio && audioEst) {
      bytes += audioEst.bytes;
      if (!audioEst.exact) exact = false;
    }
    return { bytes, exact };
  }, [
    wantText,
    hasText,
    wantTafsir,
    hasTafsir,
    wantAudio,
    hasAudio,
    audioEst,
    textEstBytes,
    tafsirEstBytes,
  ]);

  const nothingSelected =
    (!wantText || hasText) &&
    (!wantTafsir || hasTafsir) &&
    (!wantAudio || hasAudio);

  const handleStartDownload = async () => {
    if (downloading || nothingSelected) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setDownloading(true);
    setProgressPct(5);
    setStatusMsg("Menyiapkan penyimpanan offline...");

    try {
      await requestPersistentStorage();

      if (wantText && !hasText) {
        setStatusMsg("Mengunduh teks Al-Qur'an...");
        await getSurahDetail(surah.nomor);
        setHasText(true);
        setProgressPct(wantAudio && !hasAudio ? 15 : 65);
      }

      if (wantTafsir && !hasTafsir) {
        setStatusMsg("Mengunduh Tafsir Kemenag (ID)...");
        await fetchSurahTafsir(surah.nomor, "kemenag-id");
        setHasTafsir(true);
        setProgressPct(wantAudio && !hasAudio ? 25 : 90);
      }

      if (wantAudio && !hasAudio) {
        setStatusMsg("Mengunduh audio murottal ke dalam aplikasi...");
        await downloadAndSaveOfflineAudio(
          selectedQori,
          surah.nomor,
          (loaded, total) => {
            if (total > 0) {
              setProgressPct(25 + Math.round((loaded / total) * 75));
            }
          },
          controller.signal
        );
        setHasAudio(true);
      }

      setProgressPct(100);
      setStatusMsg("Tersimpan offline di dalam aplikasi!");
      onDownloaded();
      window.setTimeout(() => onClose(), 900);
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : "Unduhan gagal atau dibatalkan."
      );
    } finally {
      abortRef.current = null;
      setDownloading(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Unduh untuk Offline — ${surah.namaLatin}`}
      onClick={() => {
        if (!downloading) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3.5 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-400">
              Unduh untuk Offline
            </p>
            <h2 className="text-base font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              {surah.nomor}. {surah.namaLatin} ({surah.jumlahAyat} Ayat)
            </h2>
          </div>
          {!downloading && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              Tutup
            </button>
          )}
        </div>

        {/* Pilihan konten */}
        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2.5 text-xs sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315]">
            <span className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={hasText || wantText}
                disabled={hasText || downloading}
                onChange={(e) => setWantText(e.target.checked)}
                className="h-4 w-4 accent-teal-600"
              />
              <span>
                <strong className="block text-slate-800 dark:text-[#f1f0ea]">
                  Teks Al-Qur&apos;an
                </strong>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Arab, Latin &amp; Terjemahan ID
                </span>
              </span>
            </span>
            <span
              className={`shrink-0 text-[11px] font-semibold ${
                hasText
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {hasText ? "Tersimpan" : formatSize(textEstBytes, false)}
            </span>
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2.5 text-xs sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315]">
            <span className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={hasTafsir || wantTafsir}
                disabled={hasTafsir || downloading}
                onChange={(e) => setWantTafsir(e.target.checked)}
                className="h-4 w-4 accent-teal-600"
              />
              <span>
                <strong className="block text-slate-800 dark:text-[#f1f0ea]">
                  Tafsir Kemenag (ID)
                </strong>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Penjelasan lengkap per ayat
                </span>
              </span>
            </span>
            <span
              className={`shrink-0 text-[11px] font-semibold ${
                hasTafsir
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {hasTafsir ? "Tersimpan" : formatSize(tafsirEstBytes, false)}
            </span>
          </label>

          <div className="space-y-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 text-xs sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315]">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={hasAudio || wantAudio}
                  disabled={hasAudio || downloading}
                  onChange={(e) => setWantAudio(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
                <span>
                  <strong className="block text-slate-800 dark:text-[#f1f0ea]">
                    Audio Murottal (MP3)
                  </strong>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    Diputar langsung di dalam aplikasi
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 text-[11px] font-semibold ${
                  hasAudio
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {hasAudio
                  ? "Tersimpan"
                  : audioEst
                  ? formatSize(audioEst.bytes, audioEst.exact)
                  : "Menghitung..."}
              </span>
            </label>

            <CustomPicker
              value={selectedQori}
              onChange={(id) => setSelectedQori(id as QariKey)}
              groups={QARI_GROUPS}
              ariaLabel="Pilih Qori untuk unduhan offline"
              title="Pilih Qori' Offline"
              compact
            />
          </div>
        </div>

        {/* Ringkasan ukuran total */}
        <div className="flex items-center justify-between rounded-xl bg-teal-500/10 px-3 py-2 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            Total Perkiraan Unduhan
          </span>
          <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
            {nothingSelected
              ? "0 KB (Sudah tersimpan)"
              : formatSize(totalEstimate.bytes, totalEstimate.exact)}
          </span>
        </div>

        {nothingSelected && !downloading && (
          <p className="text-center text-[11px] text-amber-700 dark:text-amber-300">
            Centang Tafsir atau Audio di atas untuk mengunduh.
          </p>
        )}

        {downloading && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-300">
              <span>{statusMsg ?? "Mengunduh..."}</span>
              <span className="font-mono font-semibold">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {!downloading && statusMsg && (
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
            {statusMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-stone-100 sepia:border-[#d8cbb0] dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/5"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={downloading || nothingSelected}
            onClick={handleStartDownload}
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {downloading ? "Mengunduh..." : "Unduh Sekarang"}
          </button>
        </div>
      </div>
    </div>
  );
}
