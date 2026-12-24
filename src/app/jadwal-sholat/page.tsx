import Link from "next/link";
import MobileBottomNav from "@/components/MobileBottomNav";
import PrayerDashboard from "@/components/PrayerDashboard";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata = {
  title: "Jadwal Sholat & Pengingat - BilalQur'an",
  description:
    "Jadwal sholat lengkap Imsak hingga Isya standar Kemenag RI dengan koreksi menit dan pengingat adzan.",
};

export default function JadwalSholatPage() {
  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#111315]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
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
              Jadwal Sholat &amp; Adzan
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        <PrayerDashboard />
      </main>

      <MobileBottomNav active="sholat" />
    </div>
  );
}
