import type { QariKey } from "./quran";
import {
  DEFAULT_ADHAN_AUDIO_URL,
  DEFAULT_LOCATION,
  type PrayerKey,
  type PrayerLocation,
  type PrayerSchedule,
} from "./prayerTimes";

export type ThemeMode = "light" | "dark";
export type ArabicFontSize = "sm" | "md" | "lg";
export type AlarmMode = "notif" | "soft" | "adhan";

export interface LastReadBookmark {
  nomor: number;
  namaLatin: string;
  namaArab: string;
  ayat: number;
  updatedAt: number;
}

export interface AlarmSettings {
  mode: AlarmMode;
  enabledPrayers: Record<PrayerKey, boolean>;
  adhanUrl: string;
}

export interface CachedPrayerData {
  date: string;
  locationId: string;
  schedule: PrayerSchedule;
}

const KEYS = {
  LAST_READ: "alquran_last_read",
  THEME: "alquran_theme",
  ARABIC_SIZE: "alquran_arabic_size",
  SHOW_LATIN: "alquran_show_latin",
  QARI: "alquran_qari",
  PRAYER_LOCATION: "alquran_prayer_location",
  PRAYER_OFFSET: "alquran_prayer_offset",
  PRAYER_CACHE: "alquran_prayer_cache",
  ALARM_SETTINGS: "alquran_alarm_settings",
  ALARM_LAST_FIRED: "alquran_alarm_last_fired",
} as const;

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  mode: "soft",
  enabledPrayers: {
    subuh: true,
    dzuhur: true,
    ashar: true,
    maghrib: true,
    isya: true,
  },
  adhanUrl: DEFAULT_ADHAN_AUDIO_URL,
};

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function subscribeStorage(callback: () => void): () => void {
  if (!isBrowser()) return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener("alquran-storage", handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener("alquran-storage", handler);
  };
}

function notifyStorageChange(): void {
  if (isBrowser()) {
    window.dispatchEvent(new Event("alquran-storage"));
  }
}

export function getRawLastRead(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(KEYS.LAST_READ);
  } catch {
    return null;
  }
}

export function parseLastRead(raw: string | null): LastReadBookmark | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LastReadBookmark;
    if (typeof parsed.nomor === "number" && typeof parsed.ayat === "number") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getLastRead(): LastReadBookmark | null {
  return parseLastRead(getRawLastRead());
}

export function saveLastRead(bookmark: LastReadBookmark): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.LAST_READ, JSON.stringify(bookmark));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredTheme(): ThemeMode {
  if (!isBrowser()) return "light";
  try {
    const stored = window.localStorage.getItem(KEYS.THEME);
    if (stored === "dark" || stored === "light") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function saveTheme(theme: ThemeMode): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.THEME, theme);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredArabicSize(): ArabicFontSize {
  if (!isBrowser()) return "md";
  try {
    const stored = window.localStorage.getItem(KEYS.ARABIC_SIZE);
    if (stored === "sm" || stored === "md" || stored === "lg") return stored;
    return "md";
  } catch {
    return "md";
  }
}

export function saveArabicSize(size: ArabicFontSize): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.ARABIC_SIZE, size);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredShowLatin(): boolean {
  if (!isBrowser()) return true;
  try {
    const stored = window.localStorage.getItem(KEYS.SHOW_LATIN);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

export function saveShowLatin(show: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.SHOW_LATIN, String(show));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredQari(): QariKey {
  if (!isBrowser()) return "05";
  try {
    const stored = window.localStorage.getItem(KEYS.QARI);
    if (
      stored === "01" ||
      stored === "02" ||
      stored === "03" ||
      stored === "04" ||
      stored === "05"
    ) {
      return stored;
    }
    return "05";
  } catch {
    return "05";
  }
}

export function saveQari(qari: QariKey): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.QARI, qari);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

// --- Prayer & Alarm Storage ---

export function getRawPrayerLocation(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(KEYS.PRAYER_LOCATION);
  } catch {
    return null;
  }
}

export function parsePrayerLocation(raw: string | null): PrayerLocation {
  if (!raw) return DEFAULT_LOCATION;
  try {
    const parsed = JSON.parse(raw) as PrayerLocation;
    if (parsed.id && parsed.name) return parsed;
    return DEFAULT_LOCATION;
  } catch {
    return DEFAULT_LOCATION;
  }
}

export function getStoredPrayerLocation(): PrayerLocation {
  return parsePrayerLocation(getRawPrayerLocation());
}

export function savePrayerLocation(loc: PrayerLocation): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.PRAYER_LOCATION, JSON.stringify(loc));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredPrayerOffset(): number {
  if (!isBrowser()) return 0;
  try {
    const raw = window.localStorage.getItem(KEYS.PRAYER_OFFSET);
    if (!raw) return 0;
    const num = Number(raw);
    if (Number.isInteger(num) && num >= -5 && num <= 5) return num;
    return 0;
  } catch {
    return 0;
  }
}

export function savePrayerOffset(offset: number): void {
  if (!isBrowser()) return;
  try {
    const clamped = Math.max(-5, Math.min(5, Math.round(offset)));
    window.localStorage.setItem(KEYS.PRAYER_OFFSET, String(clamped));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getCachedPrayerSchedule(
  dateKey: string,
  locationId: string
): PrayerSchedule | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(KEYS.PRAYER_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPrayerData;
    if (
      parsed.date === dateKey &&
      parsed.locationId === locationId &&
      parsed.schedule
    ) {
      return parsed.schedule;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedPrayerSchedule(
  dateKey: string,
  locationId: string,
  schedule: PrayerSchedule
): void {
  if (!isBrowser()) return;
  try {
    const data: CachedPrayerData = { date: dateKey, locationId, schedule };
    window.localStorage.setItem(KEYS.PRAYER_CACHE, JSON.stringify(data));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getRawAlarmSettings(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(KEYS.ALARM_SETTINGS);
  } catch {
    return null;
  }
}

export function parseAlarmSettings(raw: string | null): AlarmSettings {
  if (!raw) return DEFAULT_ALARM_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<AlarmSettings>;
    return {
      mode:
        parsed.mode === "notif" ||
        parsed.mode === "soft" ||
        parsed.mode === "adhan"
          ? parsed.mode
          : DEFAULT_ALARM_SETTINGS.mode,
      enabledPrayers: {
        ...DEFAULT_ALARM_SETTINGS.enabledPrayers,
        ...(parsed.enabledPrayers ?? {}),
      },
      adhanUrl:
        typeof parsed.adhanUrl === "string" && parsed.adhanUrl.trim()
          ? parsed.adhanUrl.trim()
          : DEFAULT_ADHAN_AUDIO_URL,
    };
  } catch {
    return DEFAULT_ALARM_SETTINGS;
  }
}

export function getStoredAlarmSettings(): AlarmSettings {
  return parseAlarmSettings(getRawAlarmSettings());
}

export function saveAlarmSettings(settings: AlarmSettings): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.ALARM_SETTINGS, JSON.stringify(settings));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getLastFiredAlarmKey(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(KEYS.ALARM_LAST_FIRED);
  } catch {
    return null;
  }
}

export function saveLastFiredAlarmKey(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.ALARM_LAST_FIRED, key);
  } catch {
    // Ignore storage errors
  }
}
