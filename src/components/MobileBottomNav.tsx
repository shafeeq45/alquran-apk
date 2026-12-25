"use client";

import Link from "next/link";

interface MobileBottomNavProps {
  active: "home" | "quran" | "bookmark" | "sholat" | "kiblat";
}

export default function MobileBottomNav({ active }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi bawah mobile"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8]/95 dark:border-white/[0.08] dark:bg-[#181b1e]/95"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition ${
            active === "home"
              ? "text-teal-700 dark:text-teal-400"
              : "text-slate-500 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:text-teal-400"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <span>Beranda</span>
        </Link>

        <Link
          href="/quran"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition ${
            active === "quran" || active === "bookmark"
              ? "text-teal-700 dark:text-teal-400"
              : "text-slate-500 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:text-teal-400"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
          <span>Qur&apos;an</span>
        </Link>

        <Link
          href="/jadwal-sholat"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition ${
            active === "sholat"
              ? "text-teal-700 dark:text-teal-400"
              : "text-slate-500 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:text-teal-400"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <span>Sholat</span>
        </Link>

        <Link
          href="/kiblat"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition ${
            active === "kiblat"
              ? "text-teal-700 dark:text-teal-400"
              : "text-slate-500 hover:text-teal-700 sepia:text-[#6b5a48] dark:text-slate-400 dark:hover:text-teal-400"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
          </svg>
          <span>Kiblat</span>
        </Link>
      </div>
    </nav>
  );
}
