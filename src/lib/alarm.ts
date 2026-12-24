"use client";

import type { AlarmMode } from "./storage";

export const ALARM_TRIGGER_EVENT = "alquran-alarm-triggered";

let activeAdhanAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Meminta izin audio & notifikasi browser melalui interaksi pengguna.
 */
export async function unlockAudioAndNotifications(): Promise<{
  notificationPermission: NotificationPermission | "unsupported";
  audioUnlocked: boolean;
}> {
  let audioUnlocked = false;
  try {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      audioUnlocked = true;
    }
  } catch {
    audioUnlocked = false;
  }

  let notificationPermission: NotificationPermission | "unsupported" =
    "unsupported";
  if (typeof window !== "undefined" && "Notification" in window) {
    try {
      notificationPermission = await Notification.requestPermission();
    } catch {
      notificationPermission = Notification.permission;
    }
  }

  return { notificationPermission, audioUnlocked };
}

/**
 * Memainkan chime lembut menggunakan Web Audio API (tanpa file audio eksternal).
 */
export function playSoftChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 lembut

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.28;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 1.15);
    });
  } catch {
    // Abaikan jika Web Audio diblokir browser
  }
}

export function stopAdhanAudio(): void {
  if (activeAdhanAudio) {
    activeAdhanAudio.pause();
    activeAdhanAudio.currentTime = 0;
    activeAdhanAudio = null;
  }
}

export function playAdhanAudio(
  url: string,
  onFallback?: () => void
): void {
  stopAdhanAudio();

  try {
    const audio = new Audio(url);
    activeAdhanAudio = audio;

    audio.addEventListener("error", () => {
      stopAdhanAudio();
      playSoftChime();
      onFallback?.();
    });

    audio.play().catch(() => {
      stopAdhanAudio();
      playSoftChime();
      onFallback?.();
    });
  } catch {
    playSoftChime();
    onFallback?.();
  }
}

export function dispatchAlarmPauseEvent(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ALARM_TRIGGER_EVENT));
  }
}

export function triggerAlarmSound(
  mode: AlarmMode,
  adhanUrl: string,
  onFallback?: () => void
): void {
  // Jeda murattal yang sedang berjalan agar suara tidak bertumpuk
  dispatchAlarmPauseEvent();

  if (mode === "soft") {
    playSoftChime();
  } else if (mode === "adhan") {
    playAdhanAudio(adhanUrl, onFallback);
  }
}

export function showBrowserNotification(title: string, body: string): void {
  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, {
        body,
        icon: "/icon.svg",
      });
    } catch {
      // Abaikan jika notifikasi gagal dibuat
    }
  }
}
