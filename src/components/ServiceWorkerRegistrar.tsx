"use client";

import { useEffect, useState } from "react";

export default function ServiceWorkerRegistrar() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Abaikan jika browser menolak registrasi SW
        });
    }

    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-2 right-3 left-3 z-50 mx-auto flex max-w-xs items-center justify-center gap-2 rounded-full border border-amber-500/40 bg-amber-950/90 px-3 py-1.5 text-[11px] font-medium text-amber-200 shadow-lg backdrop-blur-md"
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
      <span>Mode Offline &bull; Data tersimpan tetap aktif</span>
    </div>
  );
}
