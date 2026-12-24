"use client";

import { useSyncExternalStore } from "react";
import {
  getStoredTheme,
  saveTheme,
  subscribeStorage,
  type ThemeMode,
} from "@/lib/storage";

export function applyThemeClass(next: ThemeMode): void {
  const root = document.documentElement;
  root.classList.remove("dark", "sepia");
  if (next === "dark") root.classList.add("dark");
  if (next === "sepia") root.classList.add("sepia");
}

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  light: "sepia",
  sepia: "dark",
  dark: "light",
};

const THEME_LABELS: Record<ThemeMode, string> = {
  light: "Terang",
  sepia: "Kertas",
  dark: "Gelap",
};

export default function ThemeToggle() {
  const theme = useSyncExternalStore<ThemeMode | null>(
    subscribeStorage,
    getStoredTheme,
    () => null
  );

  const current: ThemeMode = theme ?? "dark";

  const cycleTheme = () => {
    const next = NEXT_THEME[current];
    applyThemeClass(next);
    saveTheme(next);
  };

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={`Tema saat ini ${THEME_LABELS[current]}. Ketuk untuk ganti tema.`}
      title={`Tema: ${THEME_LABELS[current]}`}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-600/40 hover:text-teal-700 sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] sepia:text-[#2b241c] dark:border-white/[0.08] dark:bg-[#181b1e] dark:text-[#f1f0ea] dark:hover:border-teal-400/40 dark:hover:text-teal-400"
    >
      {current === "dark" ? (
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      ) : current === "sepia" ? (
        <svg
          className="h-3.5 w-3.5 text-amber-700"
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
      ) : (
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      )}
      <span className="hidden sm:inline">{THEME_LABELS[current]}</span>
    </button>
  );
}
