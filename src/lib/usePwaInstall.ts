"use client";

import { useCallback, useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type PwaGuideMode = "in_app" | "ios" | "android_fallback" | null;

// Simpan event beforeinstallprompt di level modul agar tidak hilang saat pindah rute
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function initGlobalListeners() {
  if (listenersInitialized || typeof window === "undefined") return;
  listenersInitialized = true;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener("appinstalled", () => {
    sharedDeferredPrompt = null;
    notifySubscribers();
  });
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;
  return mq || iosStandalone;
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /WhatsApp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export async function copyLinkWithFallback(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Lanjut ke fallback execCommand
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = url;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function usePwaInstall() {
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isInApp, setIsInApp] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [canNativePrompt, setCanNativePrompt] = useState(false);
  const [guideMode, setGuideMode] = useState<PwaGuideMode>(null);

  useEffect(() => {
    initGlobalListeners();

    const sync = () => {
      setIsStandalone(detectStandalone());
      setIsInApp(detectInAppBrowser());
      setIsIos(detectIos());
      setCanNativePrompt(sharedDeferredPrompt !== null);
      setMounted(true);
    };

    const t = window.setTimeout(sync, 0);
    subscribers.add(sync);

    const mq = window.matchMedia?.("(display-mode: standalone)");
    mq?.addEventListener?.("change", sync);

    return () => {
      window.clearTimeout(t);
      subscribers.delete(sync);
      mq?.removeEventListener?.("change", sync);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isInApp) {
      setGuideMode("in_app");
      return;
    }

    if (sharedDeferredPrompt) {
      const promptEvent = sharedDeferredPrompt;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          sharedDeferredPrompt = null;
          setCanNativePrompt(false);
          setIsStandalone(true);
          notifySubscribers();
        }
      } catch {
        setGuideMode(isIos ? "ios" : "android_fallback");
      }
      return;
    }

    if (isIos) {
      setGuideMode("ios");
      return;
    }

    setGuideMode("android_fallback");
  }, [isInApp, isIos]);

  const closeGuide = useCallback(() => setGuideMode(null), []);

  return {
    mounted,
    isStandalone,
    showInstallUi: mounted && !isStandalone,
    isInApp,
    isIos,
    canNativePrompt,
    guideMode,
    triggerInstall,
    closeGuide,
  };
}
