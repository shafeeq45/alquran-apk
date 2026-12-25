import { Suspense } from "react";
import TafsirPageClient from "@/components/TafsirPageClient";
import { getAllSurahs } from "@/lib/quran";

export const metadata = {
  title: "Tafsir Al-Qur'an - BilalQur'an",
  description:
    "Baca Tafsir Al-Qur'an Kemenag RI lengkap per surat dan ayat dari sumber equran.id v2.",
};

async function TafsirContent() {
  const surahs = await getAllSurahs().catch(() => []);
  return <TafsirPageClient surahs={surahs} />;
}

export default function TafsirPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-4 pt-6">
          <div className="h-24 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-[#181b1e]" />
        </main>
      }
    >
      <TafsirContent />
    </Suspense>
  );
}
