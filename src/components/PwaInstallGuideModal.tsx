"use client";

import { useState } from "react";
import {
  copyLinkWithFallback,
  type PwaGuideMode,
} from "@/lib/usePwaInstall";

interface PwaInstallGuideModalProps {
  mode: PwaGuideMode;
  onClose: () => void;
}

export default function PwaInstallGuideModal({
  mode,
  onClose,
}: PwaInstallGuideModalProps) {
  const [copied, setCopied] = useState(false);

  if (!mode) return null;

  const handleCopy = async () => {
    const targetUrl =
      typeof window !== "undefined" ? `${window.location.origin}/` : "";
    const ok = await copyLinkWithFallback(targetUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Pasang BilalQur'an"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-3.5 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.08] dark:bg-[#181b1e]"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
            {mode === "in_app"
              ? "Buka di Browser Utama"
              : mode === "ios"
              ? "Pasang di iPhone / iPad"
              : "Pasang ke Layar Utama"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            Tutup
          </button>
        </div>

        {mode === "in_app" && (
          <>
            <p className="text-xs leading-relaxed text-slate-600 sepia:text-[#4a3e31] dark:text-slate-300">
              Buka di <strong>Chrome (Android)</strong> atau{" "}
              <strong>Safari (iPhone)</strong> untuk memasang BilalQur&apos;an
              ke layar utama.
            </p>
            <ol className="space-y-1.5 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 text-xs text-slate-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315] dark:text-slate-200">
              <li>
                1. Ketuk menu <strong>⋮</strong> (atau ikon kompas/browser) di
                pojok layar.
              </li>
              <li>
                2. Pilih <strong>&ldquo;Buka di Browser&rdquo;</strong>, lalu
                ketuk Pasang.
              </li>
            </ol>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopy}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {copied ? "Link Tersalin!" : "Salin Link"}
              </button>
            </div>
          </>
        )}

        {mode === "ios" && (
          <>
            <ol className="space-y-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 text-xs leading-relaxed text-slate-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315] dark:text-slate-200">
              <li>
                1. Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah
                Safari.
              </li>
              <li>
                2. Geser ke bawah lalu pilih{" "}
                <strong>&ldquo;Tambahkan ke Layar Utama&rdquo;</strong>.
              </li>
            </ol>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Mengerti
              </button>
            </div>
          </>
        )}

        {mode === "android_fallback" && (
          <>
            <ol className="space-y-2 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 text-xs leading-relaxed text-slate-700 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] dark:border-white/[0.06] dark:bg-[#111315] dark:text-slate-200">
              <li>
                1. Ketuk menu titik tiga <strong>(⋮)</strong> di pojok kanan
                atas Chrome.
              </li>
              <li>
                2. Pilih <strong>&ldquo;Instal aplikasi&rdquo;</strong> atau{" "}
                <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>.
              </li>
            </ol>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Mengerti
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
