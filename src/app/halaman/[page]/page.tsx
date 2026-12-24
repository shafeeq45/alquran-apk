import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import MushafPageClient from "@/components/MushafPageClient";

interface PageProps {
  params: Promise<{ page: string }>;
}

function parsePageNumber(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 604) return null;
  return num;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { page } = await params;
  const parsed = parsePageNumber(page);
  if (!parsed) {
    return { title: "Halaman Tidak Ditemukan - BilalQur'an" };
  }
  return {
    title: `Halaman ${parsed} Mushaf - BilalQur'an`,
    description: `Baca Al-Qur'an Mushaf standar halaman ${parsed} dari 604 halaman.`,
  };
}

async function MushafPageContent({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page } = await params;
  const parsed = parsePageNumber(page);
  if (!parsed) notFound();

  return <MushafPageClient key={parsed} page={parsed} />;
}

export default function MushafPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-4 pt-6">
          <div className="h-64 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-[#181b1e]" />
        </main>
      }
    >
      <MushafPageContent params={params} />
    </Suspense>
  );
}
