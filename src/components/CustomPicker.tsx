"use client";

import { useEffect, useRef, useState } from "react";

export type PickerAccent = "emerald" | "sky" | "amber";

export interface CustomPickerOption {
  id: string;
  label: string;
  badge?: string;
  offlineStatus?: "offline" | "downloadable" | "online";
  offlineMeta?: string;
}

export interface CustomPickerGroup {
  label: string;
  accent: PickerAccent;
  options: CustomPickerOption[];
}

interface CustomPickerProps {
  value: string;
  onChange: (id: string) => void;
  groups: CustomPickerGroup[];
  ariaLabel: string;
  title?: string;
  triggerClassName?: string;
  align?: "left" | "right";
  openDirection?: "down" | "up";
  compact?: boolean;
}

const GROUP_HEADER_STYLES: Record<PickerAccent, string> = {
  emerald:
    "bg-teal-500/10 text-teal-800 border-teal-500/20 sepia:bg-emerald-900/10 sepia:text-emerald-900 dark:bg-teal-500/10 dark:text-teal-300 dark:border-teal-400/20",
  sky: "bg-sky-500/10 text-sky-800 border-sky-500/20 sepia:bg-sky-900/10 sepia:text-sky-900 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-400/20",
  amber:
    "bg-amber-500/10 text-amber-800 border-amber-500/20 sepia:bg-amber-900/10 sepia:text-amber-900 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-400/20",
};

const ACTIVE_ITEM_STYLES: Record<PickerAccent, string> = {
  emerald:
    "bg-teal-500/15 text-teal-900 sepia:bg-emerald-900/12 sepia:text-emerald-950 dark:bg-teal-500/20 dark:text-teal-200",
  sky: "bg-sky-500/15 text-sky-900 sepia:bg-sky-900/12 sepia:text-sky-950 dark:bg-sky-500/20 dark:text-sky-200",
  amber:
    "bg-amber-500/15 text-amber-900 sepia:bg-amber-900/12 sepia:text-amber-950 dark:bg-amber-500/20 dark:text-amber-200",
};

const BADGE_STYLES: Record<PickerAccent, string> = {
  emerald:
    "bg-teal-500/15 text-teal-800 dark:bg-teal-400/20 dark:text-teal-200",
  sky: "bg-sky-500/15 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200",
  amber:
    "bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200",
};

export default function CustomPicker({
  value,
  onChange,
  groups,
  ariaLabel,
  title,
  triggerClassName = "",
  align = "left",
  openDirection = "down",
  compact = false,
}: CustomPickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  let selectedOption: CustomPickerOption | undefined;
  let selectedAccent: PickerAccent = "emerald";
  for (const g of groups) {
    const found = g.options.find((o) => o.id === value);
    if (found) {
      selectedOption = found;
      selectedAccent = g.accent;
      break;
    }
  }

  useEffect(() => {
    if (!open) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleOutside);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  const handleSelect = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  const listContent = (
    <div className="divide-y divide-stone-200/80 sepia:divide-[#d8cbb0] dark:divide-white/[0.08]">
      {groups.map((group) => (
        <div key={group.label}>
          <div
            className={`border-y px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase first:border-t-0 ${GROUP_HEADER_STYLES[group.accent]}`}
          >
            {group.label}
          </div>
          <div className="py-1">
            {group.options.map((opt) => {
              const isSelected = opt.id === value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(opt.id)}
                  className={`flex w-full items-center justify-between gap-2 border-l-2 px-3 py-2 text-left text-xs font-medium transition ${
                    isSelected
                      ? `border-teal-500 ${ACTIVE_ITEM_STYLES[group.accent]}`
                      : "border-transparent text-slate-700 hover:bg-stone-100 sepia:text-[#2b241c] sepia:hover:bg-[#ebe0c5]/60 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500"
                      />
                    )}
                    <span className="truncate">{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${BADGE_STYLES[group.accent]}`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </span>

                  <span className="flex shrink-0 items-center gap-1.5">
                    {opt.offlineStatus === "offline" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Offline
                      </span>
                    )}
                    {opt.offlineStatus === "downloadable" &&
                      (opt.offlineMeta ? (
                        <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {opt.offlineMeta}
                        </span>
                      ) : (
                        <svg
                          className="h-3.5 w-3.5 text-slate-400/70 dark:text-slate-500"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-label="Siap diunduh offline"
                        >
                          <path d="M12 3v12m0 0-4-4m4 4 4-4" />
                          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                        </svg>
                      ))}
                    {opt.offlineStatus === "online" && (
                      <span className="rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                        Online
                      </span>
                    )}
                    {isSelected && !opt.offlineStatus && (
                      <svg
                        className="h-3.5 w-3.5 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 text-left text-xs font-medium text-slate-800 transition outline-none hover:border-teal-500/40 focus:border-teal-500 sepia:border-[#d8cbb0] sepia:bg-[#f4ecd8] sepia:text-[#2b241c] dark:border-white/[0.1] dark:bg-[#111315] dark:text-[#f1f0ea] ${
          compact ? "px-2 py-1.5" : "px-3 py-2"
        } ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">
            {selectedOption?.label ?? "Pilih..."}
          </span>
          {selectedOption?.badge && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${BADGE_STYLES[selectedAccent]}`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>
        <svg
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <>
          {/* Mobile bottom-sheet */}
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-xs sm:hidden"
          >
            <div
              role="listbox"
              aria-label={ariaLabel}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.1] dark:bg-[#181b1e]"
            >
              <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-2.5 sepia:border-[#d8cbb0] dark:border-white/[0.08]">
                <span className="text-xs font-bold text-slate-900 sepia:text-[#2b241c] dark:text-[#f1f0ea]">
                  {title ?? ariaLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  Tutup
                </button>
              </div>
              <div className="overflow-y-auto">{listContent}</div>
            </div>
          </div>

          {/* Desktop floating popover */}
          <div
            role="listbox"
            aria-label={ariaLabel}
            className={`absolute z-40 hidden max-h-72 min-w-[230px] overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-2xl sm:block sepia:border-[#d8cbb0] sepia:bg-[#fbf5e6] dark:border-white/[0.1] dark:bg-[#181b1e] ${
              align === "right" ? "right-0" : "left-0"
            } ${openDirection === "up" ? "bottom-full mb-2" : "top-full mt-1.5"}`}
          >
            {listContent}
          </div>
        </>
      )}
    </div>
  );
}
