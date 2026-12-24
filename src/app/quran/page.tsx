import { Suspense } from "react";
import Link from "next/link";
import QuranListClient from "@/components/QuranListClient";
import { getAllSurahs, type SurahSummary } from "@/lib/quran";

async function QuranContent() {
  let surahs: SurahSummary[] = [];
  let errorMessage: string | null = null;

  try {
    surahs = await getAllSurahs();
  } catch (err) {
    errorMessage =
      err instanceof Error
        ? err.message
        : "Gagal mengambil data surat dari server.";
  }

  if (errorMessage) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 text-center">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs dark:border-white/[0.08] dark:bg-[#181b1e]">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-[#f1f0ea]">
            Gagal Memuat Daftar Surat
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {errorMessage}
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  return <QuranListClient surahs={surahs} />;
}

function QuranLoadingFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6">
      <div className="h-12 animate-pulse rounded-xl bg-stone-200/70 dark:bg-[#181b1e]" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="h-14 animate-pulse rounded-xl bg-stone-200/70 dark:bg-[#181b1e]"
          />
        ))}
      </div>
    </main>
  );
}

export default function QuranPage() {
  return (
    <Suspense fallback={<QuranLoadingFallback />}>
      <QuranContent />
    </Suspense>
  );
}
