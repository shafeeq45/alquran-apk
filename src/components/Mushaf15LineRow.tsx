"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

interface Mushaf15LineRowProps {
  children: ReactNode;
  className?: string;
}

/**
 * Menjaga satu baris Mushaf 15 Baris agar tidak pernah meluber keluar bingkai
 * di layar HP (360px–430px), termasuk baris padat seperti Hal. 128 baris ke-7.
 * Mengukur scrollWidth vs clientWidth setelah render & setelah font siap.
 */
export default function Mushaf15LineRow({
  children,
  className = "",
}: Mushaf15LineRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    const fit = () => {
      el.style.fontSize = "";
      const cw = el.clientWidth;
      const sw = el.scrollWidth;
      if (cw > 0 && sw > cw + 1) {
        const computed = parseFloat(window.getComputedStyle(el).fontSize) || 16;
        const nextPx = Math.max(10.5, computed * (cw / sw) * 0.96);
        el.style.fontSize = `${nextPx.toFixed(2)}px`;
      }
    };

    fit();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(fit);
      ro.observe(el);
    }

    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) fit();
      });
    }

    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [children]);

  return (
    <div
      ref={rowRef}
      className={`flex w-full min-w-0 items-center justify-between gap-[0.1em] overflow-hidden border-b border-stone-200/40 pb-0.5 sepia:border-[#9e4f32]/12 dark:border-white/[0.04] ${className}`}
    >
      {children}
    </div>
  );
}
