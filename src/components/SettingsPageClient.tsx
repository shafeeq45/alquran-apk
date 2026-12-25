"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  parseTajweedMarkup,
  TAJWEED_LEGEND,
  TAJWEED_PREVIEW_MARKUP,
  TAJWEED_PREVIEW_PLAIN,
} from "@/lib/tajweed";
import {
  getStoredArabicSize,
  getStoredBgAnimation,
  getStoredReadingView,
  getStoredShowLatin,
  getStoredShowTajweed,
  getStoredShowTranslation,
  getStoredSkyPreview,
  getStoredSwipeDirection,
  getStoredTheme,
  saveBgAnimation,
  saveReadingView,
  saveShowLatin,
  saveShowTajweed,
  saveShowTranslation,
  saveSkyPreview,
  saveSwipeDirection,
  saveTheme,
  subscribeStorage,
  type ArabicFontSize,
  type BgAnimationMode,
  type ReadingViewMode,
  type SkyPreview,
  type SwipeDirection,
  type ThemeMode,
} from "@/lib/storage";
import ArabicFontSizeControl from "./ArabicFontSizeControl";
import MobileBottomNav from "./MobileBottomNav";
import OfflineManagerCard from "./OfflineManagerCard";
import PwaInstallGuideModal from "./PwaInstallGuideModal";
import { applyThemeClass } from "./ThemeToggle";
import { usePwaInstall } from "@/lib/usePwaInstall";

const OPTION_BASE =
  "rounded-xl border py-2.5 px-2 text-xs font-semibold transition";
const OPTION_ON =
  "border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300";
const OPTION_OFF =
  "border-stone-200 bg-stone-50 text-slate-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.08] dark:bg-[#111315] dark:text-slate-300";

const SECTION_CLASS =
  "rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]";

export default function SettingsPageClient() {
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    getStoredTheme,
    () => "dark"
  );
  const readingView = useSyncExternalStore<ReadingViewMode>(
    subscribeStorage,
    getStoredReadingView,
    () => "mushaf"
  );
  const arabicSize = useSyncExternalStore<ArabicFontSize>(
    subscribeStorage,
    getStoredArabicSize,
    () => 20
  );
  const showLatin = useSyncExternalStore(
    subscribeStorage,
    getStoredShowLatin,
    () => true
  );
  const showTranslation = useSyncExternalStore(
    subscribeStorage,
    getStoredShowTranslation,
    () => true
  );
  const showTajweed = useSyncExternalStore(
    subscribeStorage,
    getStoredShowTajweed,
    () => false
  );
  const swipeDir = useSyncExternalStore<SwipeDirection>(
    subscribeStorage,
    getStoredSwipeDirection,
    () => "rtl"
  );
  const skyPreview = useSyncExternalStore<SkyPreview>(
    subscribeStorage,
    getStoredSkyPreview,
    () => "auto"
  );
  const bgAnimation = useSyncExternalStore<BgAnimationMode>(
    subscribeStorage,
    getStoredBgAnimation,
    () => "on"
  );
  const { showInstallUi, guideMode, triggerInstall, closeGuide } =
    usePwaInstall();

  const handleTheme = (mode: ThemeMode) => {
    applyThemeClass(mode);
    saveTheme(mode);
  };

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 py-3">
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
          <h1 className="text-base font-bold tracking-tight text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Pengaturan
          </h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pt-5">
        {/* Tema Aplikasi */}
        <section className={SECTION_CLASS}>
          <h2 className="mb-2.5 text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Tema Aplikasi
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "dark", label: "Gelap Matte" },
                { id: "sepia", label: "Kertas" },
                { id: "light", label: "Terang" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTheme(t.id)}
                className={`${OPTION_BASE} ${theme === t.id ? OPTION_ON : OPTION_OFF}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {/* Ukuran Teks Arab Numerik + Pratinjau Langsung */}
        <section className={SECTION_CLASS}>
          <h2 className="mb-2.5 text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Ukuran Teks Arab &amp; Pratinjau Langsung
          </h2>
          <ArabicFontSizeControl value={arabicSize} />
          <div className="mt-3 rounded-xl border border-[#c28e5c]/35 bg-stone-50/80 px-4 py-3 text-center sepia:border-[#a65a3c]/35 sepia:bg-[#f4ecd8] dark:border-[#c9a962]/25 dark:bg-[#111315]">
            <p className="mb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Pratinjau &bull; {arabicSize}px &bull;{" "}
              {showTajweed ? "Tajwid Warna" : "Uthmani Polos"}
            </p>
            <p
              lang="ar"
              dir="rtl"
              style={{ fontSize: `${arabicSize}px`, lineHeight: 2.3 }}
              className="font-arabic text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]"
            >
              {showTajweed
                ? parseTajweedMarkup(TAJWEED_PREVIEW_MARKUP).map((seg, idx) =>
                    seg.colorClass ? (
                      <span key={idx} className={`inline ${seg.colorClass}`}>
                        {seg.text}
                      </span>
                    ) : (
                      <span key={idx} className="inline">
                        {seg.text}
                      </span>
                    )
                  )
                : TAJWEED_PREVIEW_PLAIN}
            </p>
          </div>
        </section>

        {/* Preferensi Baca Default */}
        <section className={`${SECTION_CLASS} space-y-4`}>
          <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Preferensi Baca
          </h2>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Mode Baca Default
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "mushaf", label: "Mushaf 15 Baris" },
                  { id: "list", label: "Baris Vertikal" },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => saveReadingView(v.id)}
                  className={`${OPTION_BASE} ${readingView === v.id ? OPTION_ON : OPTION_OFF}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => saveShowLatin(!showLatin)}
              className={`${OPTION_BASE} ${showLatin ? OPTION_ON : OPTION_OFF}`}
            >
              Latin: {showLatin ? "On" : "Off"}
            </button>
            <button
              type="button"
              onClick={() => saveShowTranslation(!showTranslation)}
              className={`${OPTION_BASE} ${showTranslation ? OPTION_ON : OPTION_OFF}`}
            >
              Terjemahan: {showTranslation ? "On" : "Off"}
            </button>
          </div>

          {/* Tajwid Warna */}
          <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800 sepia:text-[#2b241c] dark:text-slate-200">
                  Tajwid Warna (Mushaf 604 Halaman)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Menggunakan markup resmi edisi quran-tajweed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveShowTajweed(!showTajweed)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  showTajweed
                    ? "bg-teal-600 text-white"
                    : "bg-stone-200 text-slate-700 dark:bg-white/10 dark:text-slate-300"
                }`}
              >
                {showTajweed ? "On" : "Off"}
              </button>
            </div>

            {showTajweed && (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-stone-200/70 bg-stone-50/70 p-3 text-[11px] sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315]">
                {TAJWEED_LEGEND.map((item) => (
                  <div key={item.label} className="flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dot}`}
                    />
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong>{item.label}</strong> ({item.desc})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Arah Geser Halaman Mushaf */}
          <div className="border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
            <p className="mb-1.5 text-xs font-semibold text-slate-800 sepia:text-[#2b241c] dark:text-slate-200">
              Arah Geser Halaman Mushaf
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => saveSwipeDirection("rtl")}
                className={`${OPTION_BASE} ${swipeDir === "rtl" ? OPTION_ON : OPTION_OFF}`}
              >
                RTL Buku Arab (Standar)
              </button>
              <button
                type="button"
                onClick={() => saveSwipeDirection("ltr")}
                className={`${OPTION_BASE} ${swipeDir === "ltr" ? OPTION_ON : OPTION_OFF}`}
              >
                LTR Buku Latin
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {swipeDir === "rtl"
                ? "Geser ke kanan = halaman berikutnya, geser ke kiri = sebelumnya."
                : "Geser ke kiri = halaman berikutnya, geser ke kanan = sebelumnya."}
            </p>
          </div>
        </section>

        {/* Pratinjau Suasana Langit */}
        <section className={SECTION_CLASS}>
          <h2 className="mb-2.5 text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Pratinjau Suasana Langit Beranda
          </h2>
          <div className="grid grid-cols-5 gap-1.5">
            {(
              [
                { id: "auto", label: "Otomatis" },
                { id: "pagi", label: "Pagi" },
                { id: "siang", label: "Siang" },
                { id: "sore", label: "Sore" },
                { id: "malam", label: "Malam" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => saveSkyPreview(s.id)}
                className={`${OPTION_BASE} px-1 text-[11px] ${skyPreview === s.id ? OPTION_ON : OPTION_OFF}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            &ldquo;Otomatis&rdquo; mengikuti jam lokal kota terpilih.
          </p>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-stone-200/70 pt-3 dark:border-white/[0.06]">
            <div>
              <p className="text-xs font-semibold text-slate-800 sepia:text-[#2b241c] dark:text-slate-200">
                Animasi Latar
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pilih Hemat untuk menghentikan gerak partikel di HP.
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {(
                [
                  { id: "on", label: "Aktif" },
                  { id: "eco", label: "Hemat" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => saveBgAnimation(opt.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    bgAnimation === opt.id ? OPTION_ON : OPTION_OFF
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Pasang BilalQur'an di HP (otomatis hilang saat sudah standalone) */}
        {showInstallUi && (
          <section className={SECTION_CLASS}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  Pasang BilalQur&apos;an di HP
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Akses cepat dari layar utama tanpa bilah alamat browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="shrink-0 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                Pasang
              </button>
            </div>
          </section>
        )}

        {/* Mode Offline (IndexedDB + Service Worker) */}
        <OfflineManagerCard />

        {/* Info & Sumber Data */}
        <section className={`${SECTION_CLASS} space-y-2 text-xs leading-relaxed text-slate-600 sepia:text-[#4a3e31] dark:text-slate-300`}>
          <h2 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            Info &amp; Sumber Data
          </h2>
          <p>
            &bull; <strong>Mode Surat &amp; Audio:</strong> API publik{" "}
            <strong>equran.id v2</strong>.
          </p>
          <p>
            &bull; <strong>Mushaf 15 Baris Standar Madinah:</strong>{" "}
            <strong>api.quran.com v4</strong> (metadata <code>line_number</code>{" "}
            per kata).
          </p>
          <p>
            &bull; <strong>Mushaf 604 Halaman &amp; Tajwid:</strong>{" "}
            <strong>api.alquran.cloud</strong> (edisi{" "}
            <code>quran-uthmani</code> &amp; <code>quran-tajweed</code>).
          </p>
          <p>
            &bull; <strong>Tafsir:</strong> Kemenag RI, Al-Mukhtasar &amp;
            As-Sa&apos;di [ID], Ibnu Katsir &amp; Al-Jalalain [EN/AR], serta
            Ath-Thabari [AR] (equran.id v2 &amp; <code>spa5k/tafsir_api</code>).
            Tafsir berhak cipta (Al-Azhar &amp; Fi Zhilalil Qur&apos;an) tidak
            disertakan.
          </p>
          <p>
            &bull; <strong>Jadwal Sholat:</strong> standar{" "}
            <strong>Kemenag RI</strong> (via MyQuran &amp; Aladhan).
          </p>
          <p className="border-t border-stone-200/70 pt-2 text-[11px] text-amber-700 dark:border-white/[0.06] dark:text-amber-300">
            Catatan: untuk kepastian hafalan, hukum tajwid, dan waqaf-ibtida,
            tetap rujuk mushaf cetak ter-tashih.
          </p>
        </section>
      </main>

      <MobileBottomNav active="home" />
      <PwaInstallGuideModal mode={guideMode} onClose={closeGuide} />
    </div>
  );
}
