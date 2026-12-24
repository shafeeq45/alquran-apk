"use client";

import { useEffect, useState } from "react";

const INTRO_SESSION_KEY = "bilalquran_intro_seen";

export default function WelcomeIntro() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(INTRO_SESSION_KEY) === "1";
    } catch {
      seen = false;
    }

    if (seen) return;

    const showTimer = window.setTimeout(() => {
      setVisible(true);
      try {
        window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
      } catch {
        // Abaikan jika sessionStorage diblokir
      }
    }, 0);

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 1300);

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1680);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  const handleSkip = () => {
    setFading(true);
    window.setTimeout(() => setVisible(false), 200);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Sambutan BilalQur'an"
      onClick={handleSkip}
      className={`fixed inset-0 z-[60] flex cursor-pointer flex-col items-center justify-center bg-gradient-to-b from-[#064e3b] via-[#0f766e] to-[#0d9488] px-6 text-center text-white transition-opacity duration-350 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="animate-bilal-intro flex flex-col items-center">
        <div className="rounded-3xl bg-white/10 p-3 shadow-2xl ring-1 ring-amber-300/30 backdrop-blur-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo.svg"
            alt="Logo BilalQur'an"
            className="h-20 w-20 rounded-2xl"
          />
        </div>

        <p
          lang="ar"
          dir="rtl"
          className="font-arabic mt-6 text-4xl leading-relaxed text-amber-200 sm:text-5xl"
        >
          أَهْلًا وَسَهْلًا
        </p>

        <h2 className="mt-2 text-lg font-semibold tracking-wide text-teal-50 sm:text-xl">
          Selamat Datang di BilalQur&apos;an
        </h2>

        <p className="mt-6 text-xs text-teal-100/75">
          Ketuk di mana saja untuk lewati
        </p>
      </div>
    </div>
  );
}
