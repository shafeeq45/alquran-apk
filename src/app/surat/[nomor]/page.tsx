import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import SurahDetailClient from "@/components/SurahDetailClient";
import { getSurahDetail, type SurahDetail } from "@/lib/quran";

interface PageProps {
  params: Promise<{ nomor: string }>;
}

function parseSurahNumber(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 114) return null;
  return num;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { nomor } = await params;
  const parsed = parseSurahNumber(nomor);
  if (!parsed) {
    return { title: "Surat Tidak Ditemukan - Al-Qur'an Digital" };
  }

  try {
    const surah = await getSurahDetail(parsed);
    return {
      title: `${surah.namaLatin} (${surah.arti}) - Al-Qur'an Digital`,
      description: `Baca surat ${surah.namaLatin} (${surah.jumlahAyat} ayat) beserta teks Arab, Latin, terjemahan Indonesia, dan audio murattal.`,
    };
  } catch {
    return { title: `Surat ${parsed} - Al-Qur'an Digital` };
  }
}

async function SurahDetailContent({
  params,
}: {
  params: Promise<{ nomor: string }>;
}) {
  const { nomor } = await params;
  const parsed = parseSurahNumber(nomor);

  if (!parsed) {
    notFound();
  }

  let surah: SurahDetail | null = null;
  let errorMessage: string | null = null;

  try {
    surah = await getSurahDetail(parsed);
  } catch (err) {
    errorMessage =
      err instanceof Error
        ? err.message
        : "Gagal mengambil detail surat dari server.";
  }

  if (errorMessage || !surah) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 text-center">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-800">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Gagal Memuat Surat
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {errorMessage}
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition hover:bg-teal-800"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  return <SurahDetailClient surah={surah} />;
}

function SurahLoadingFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6">
      <div className="h-36 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-slate-800" />
      <div className="mt-5 h-12 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-slate-800" />
      <div className="mt-5 space-y-4">
        <div className="h-40 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-slate-800" />
        <div className="h-40 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-slate-800" />
      </div>
    </main>
  );
}

export default function SurahDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<SurahLoadingFallback />}>
      <SurahDetailContent params={params} />
    </Suspense>
  );
}
