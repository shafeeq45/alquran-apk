import { Suspense } from "react";
import SurahListClient from "@/components/SurahListClient";
import { getAllSurahs, type SurahSummary } from "@/lib/quran";

async function HomeContent() {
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
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-800">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Gagal Memuat Data
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {errorMessage}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Pastikan koneksi internet tersedia lalu muat ulang halaman.
          </p>
        </div>
      </main>
    );
  }

  return <SurahListClient surahs={surahs} />;
}

function HomeLoadingFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6">
      <div className="h-12 animate-pulse rounded-xl bg-stone-200/70 dark:bg-slate-800" />
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="h-20 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-slate-800"
          />
        ))}
      </div>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeLoadingFallback />}>
      <HomeContent />
    </Suspense>
  );
}
