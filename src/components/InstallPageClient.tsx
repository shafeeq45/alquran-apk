"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { usePwaInstall } from "@/lib/usePwaInstall";
import PwaInstallGuideModal from "./PwaInstallGuideModal";

export default function InstallPageClient() {
  const router = useRouter();
  const {
    mounted,
    isStandalone,
    isInApp,
    isIos,
    canNativePrompt,
    guideMode,
    triggerInstall,
    closeGuide,
  } = usePwaInstall();

  // Jika sudah dibuka sebagai aplikasi terpasang (standalone), langsung arahkan ke beranda
  useEffect(() => {
    if (mounted && isStandalone) {
      router.replace("/");
    }
  }, [mounted, isStandalone, router]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <main className="w-full max-w-sm space-y-6 rounded-3xl border border-stone-200/90 bg-white p-6 text-center shadow-sm sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]">
        <div className="flex flex-col items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo.svg"
            alt="Logo BilalQur'an"
            className="h-16 w-16 rounded-2xl shadow-md"
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-wide text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
              BilalQur&apos;an
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 sepia:text-[#5c4a38] dark:text-slate-400">
              Al-Qur&apos;an Digital 15 Baris, Tafsir, Jadwal Sholat &amp; Arah
              Kiblat — ringan &amp; siap dibaca offline.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 active:scale-[0.99]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12m0 0-4-4m4 4 4-4" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
            <span>Pasang BilalQur&apos;an</span>
          </button>

          <Link
            href="/"
            className="flex w-full items-center justify-center rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-teal-500/40 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#2b241c] dark:border-white/[0.1] dark:bg-[#111315] dark:text-slate-200"
          >
            Buka di Web Saja
          </Link>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {mounted && isInApp
            ? "Terdeteksi dibuka dari browser in-app. Ketuk Pasang untuk panduan membuka di Chrome/Safari."
            : mounted && isIos
            ? "Di iPhone/iPad: ketuk tombol di atas untuk melihat panduan 2 langkah Safari."
            : mounted && canNativePrompt
            ? "Perangkat Anda mendukung pemasangan instan 1 ketukan."
            : "Tanpa Play Store & hemat penyimpanan. Bisa tetap dibaca langsung di web."}
        </p>
      </main>

      <PwaInstallGuideModal mode={guideMode} onClose={closeGuide} />
    </div>
  );
}
