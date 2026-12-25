import { QARI_LIST, type QariKey } from "./quran";
import {
  DEFAULT_ADHAN_AUDIO_URL,
  DEFAULT_LOCATION,
  DEFAULT_MUADZIN_ID,
  getAdhanUrlByMuadzinId,
  type PrayerKey,
  type PrayerLocation,
  type PrayerSchedule,
} from "./prayerTimes";

export type ThemeMode = "light" | "sepia" | "dark";
export const ARABIC_FONT_SIZES = [
  12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40,
] as const;
export type ArabicFontSize = number;
export type ReadingViewMode = "list" | "mushaf";
export type MushafLayoutMode = "15lines" | "free";
export type SkyPreview = "auto" | "pagi" | "siang" | "sore" | "malam";
export type BgAnimationMode = "on" | "eco";
export type SwipeDirection = "rtl" | "ltr";
export type AlarmMode = "notif" | "soft" | "adhan";
export type BookmarkColor = "emerald" | "amber" | "sky" | "rose" | "violet";

export interface LastReadBookmark {
  nomor: number;
  namaLatin: string;
  namaArab: string;
  ayat: number;
  updatedAt: number;
}

export interface BookmarkLabel {
  id: string;
  name: string;
  color: BookmarkColor;
  isDefault: boolean;
  position: LastReadBookmark | null;
}

export interface AlarmSettings {
  mode: AlarmMode;
  enabledPrayers: Record<PrayerKey, boolean>;
  muadzinId: string;
  adhanUrl: string;
}

export interface CachedPrayerData {
  date: string;
  locationId: string;
  schedule: PrayerSchedule;
}

const KEYS = {
  LAST_READ: "alquran_last_read",
  BOOKMARK_LABELS: "alquran_bookmark_labels",
  THEME: "alquran_theme",
  ARABIC_SIZE: "alquran_arabic_size",
  SHOW_LATIN: "alquran_show_latin",
  SHOW_TRANSLATION: "alquran_show_translation",
  SHOW_TAJWEED: "bilalquran_show_tajweed",
  SWIPE_DIRECTION: "bilalquran_swipe_direction",
  MUSHAF_LAYOUT: "bilalquran_mushaf_layout",
  TAFSIR_SOURCE: "bilalquran_tafsir_source",
  READING_VIEW: "alquran_reading_view",
  LAST_MUSHAF_PAGE: "bilalquran_last_mushaf_page",
  SKY_PREVIEW: "bilalquran_sky_preview",
  BG_ANIMATION: "bilalquran_bg_animation",
  QARI: "alquran_qari",
  PREFERRED_AYAT_QARI: "bilalquran_preferred_ayat_qari",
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
  muadzinId: DEFAULT_MUADZIN_ID,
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

export const DEFAULT_BOOKMARK_LABELS: BookmarkLabel[] = [
  { id: "tilawah", name: "Tilawah", color: "emerald", isDefault: true, position: null },
  { id: "hafalan", name: "Hafalan", color: "amber", isDefault: true, position: null },
  { id: "murajaah", name: "Murajaah", color: "sky", isDefault: true, position: null },
];

export const BOOKMARK_COLOR_STYLES: Record<
  BookmarkColor,
  { badge: string; chip: string; dot: string; activeBtn: string }
> = {
  emerald: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-600/30 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/30",
    chip: "border-emerald-700/25 bg-gradient-to-r from-emerald-700 to-teal-700 text-white dark:from-emerald-800 dark:to-teal-800",
    dot: "bg-emerald-500",
    activeBtn: "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950/60 dark:text-emerald-200",
  },
  amber: {
    badge: "bg-amber-50 text-amber-800 border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-400/30",
    chip: "border-amber-600/25 bg-gradient-to-r from-amber-600 to-yellow-600 text-white dark:from-amber-700 dark:to-yellow-700",
    dot: "bg-amber-500",
    activeBtn: "border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-200",
  },
  sky: {
    badge: "bg-sky-50 text-sky-800 border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-400/30",
    chip: "border-sky-600/25 bg-gradient-to-r from-sky-700 to-cyan-700 text-white dark:from-sky-800 dark:to-cyan-800",
    dot: "bg-sky-500",
    activeBtn: "border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-400/50 dark:bg-sky-950/60 dark:text-sky-200",
  },
  rose: {
    badge: "bg-rose-50 text-rose-800 border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-400/30",
    chip: "border-rose-600/25 bg-gradient-to-r from-rose-700 to-pink-700 text-white dark:from-rose-800 dark:to-pink-800",
    dot: "bg-rose-500",
    activeBtn: "border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400/50 dark:bg-rose-950/60 dark:text-rose-200",
  },
  violet: {
    badge: "bg-violet-50 text-violet-800 border-violet-500/30 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-400/30",
    chip: "border-violet-600/25 bg-gradient-to-r from-violet-700 to-purple-700 text-white dark:from-violet-800 dark:to-purple-800",
    dot: "bg-violet-500",
    activeBtn: "border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400/50 dark:bg-violet-950/60 dark:text-violet-200",
  },
};

export function getRawBookmarkLabels(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(KEYS.BOOKMARK_LABELS);
  } catch {
    return null;
  }
}

export function parseBookmarkLabels(
  raw: string | null,
  legacyRaw?: string | null
): BookmarkLabel[] {
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as BookmarkLabel[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // fallback ke default + migrasi
    }
  }

  // Backward-compatible migration dari alquran_last_read versi sebelumnya
  const legacy = parseLastRead(legacyRaw ?? null);
  return DEFAULT_BOOKMARK_LABELS.map((item) =>
    item.id === "tilawah" && legacy ? { ...item, position: legacy } : { ...item }
  );
}

function writeBookmarkLabels(labels: BookmarkLabel[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.BOOKMARK_LABELS, JSON.stringify(labels));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function setBookmarkForLabel(
  labelId: string,
  position: Omit<LastReadBookmark, "updatedAt"> & { updatedAt?: number }
): void {
  const fullPosition: LastReadBookmark = {
    ...position,
    updatedAt: position.updatedAt ?? Date.now(),
  };
  const current = parseBookmarkLabels(getRawBookmarkLabels(), getRawLastRead());
  const next = current.map((item) =>
    item.id === labelId ? { ...item, position: fullPosition } : item
  );
  writeBookmarkLabels(next);
  if (labelId === "tilawah") {
    saveLastRead(fullPosition);
  }
}

export function clearBookmarkForLabel(labelId: string): void {
  const current = parseBookmarkLabels(getRawBookmarkLabels(), getRawLastRead());
  const next = current.map((item) =>
    item.id === labelId ? { ...item, position: null } : item
  );
  writeBookmarkLabels(next);
}

export function createCustomBookmarkLabel(
  name: string,
  color: BookmarkColor
): BookmarkLabel | null {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return null;

  const current = parseBookmarkLabels(getRawBookmarkLabels(), getRawLastRead());
  const newLabel: BookmarkLabel = {
    id: `custom-${Date.now()}`,
    name: trimmed,
    color,
    isDefault: false,
    position: null,
  };
  writeBookmarkLabels([...current, newLabel]);
  return newLabel;
}

export function deleteCustomBookmarkLabel(labelId: string): void {
  const current = parseBookmarkLabels(getRawBookmarkLabels(), getRawLastRead());
  const next = current.filter((item) => item.isDefault || item.id !== labelId);
  writeBookmarkLabels(next);
}

export function getStoredTheme(): ThemeMode {
  if (!isBrowser()) return "dark";
  try {
    const stored = window.localStorage.getItem(KEYS.THEME);
    if (stored === "dark" || stored === "light" || stored === "sepia") {
      return stored;
    }
    return "dark";
  } catch {
    return "dark";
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
  if (!isBrowser()) return 20;
  try {
    const stored = window.localStorage.getItem(KEYS.ARABIC_SIZE);
    if (!stored) return 20;
    if (stored === "sm") return 18;
    if (stored === "md") return 22;
    if (stored === "lg") return 26;
    const num = Number(stored);
    if (Number.isFinite(num) && num >= 12 && num <= 40) return num;
    return 20;
  } catch {
    return 20;
  }
}

export function saveArabicSize(size: ArabicFontSize): void {
  if (!isBrowser()) return;
  try {
    const clamped = Math.max(12, Math.min(40, Math.round(size)));
    window.localStorage.setItem(KEYS.ARABIC_SIZE, String(clamped));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredShowTajweed(): boolean {
  if (!isBrowser()) return false;
  try {
    return window.localStorage.getItem(KEYS.SHOW_TAJWEED) === "true";
  } catch {
    return false;
  }
}

export function saveShowTajweed(show: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.SHOW_TAJWEED, String(show));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredSwipeDirection(): SwipeDirection {
  if (!isBrowser()) return "rtl";
  try {
    const stored = window.localStorage.getItem(KEYS.SWIPE_DIRECTION);
    return stored === "ltr" ? "ltr" : "rtl";
  } catch {
    return "rtl";
  }
}

export function saveSwipeDirection(dir: SwipeDirection): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.SWIPE_DIRECTION, dir);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredMushafLayout(): MushafLayoutMode {
  if (!isBrowser()) return "15lines";
  try {
    const stored = window.localStorage.getItem(KEYS.MUSHAF_LAYOUT);
    return stored === "free" ? "free" : "15lines";
  } catch {
    return "15lines";
  }
}

export function saveMushafLayout(mode: MushafLayoutMode): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.MUSHAF_LAYOUT, mode);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredTafsirSource(): string {
  if (!isBrowser()) return "kemenag-id";
  try {
    return window.localStorage.getItem(KEYS.TAFSIR_SOURCE) || "kemenag-id";
  } catch {
    return "kemenag-id";
  }
}

export function saveTafsirSource(sourceId: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.TAFSIR_SOURCE, sourceId);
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

export function getStoredShowTranslation(): boolean {
  if (!isBrowser()) return true;
  try {
    const stored = window.localStorage.getItem(KEYS.SHOW_TRANSLATION);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

export function saveShowTranslation(show: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.SHOW_TRANSLATION, String(show));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredReadingView(): ReadingViewMode {
  if (!isBrowser()) return "mushaf";
  try {
    const stored = window.localStorage.getItem(KEYS.READING_VIEW);
    if (stored === "list" || stored === "mushaf") return stored;
    return "mushaf";
  } catch {
    return "mushaf";
  }
}

export function saveReadingView(view: ReadingViewMode): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.READING_VIEW, view);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredSkyPreview(): SkyPreview {
  if (!isBrowser()) return "auto";
  try {
    const stored = window.localStorage.getItem(KEYS.SKY_PREVIEW);
    if (
      stored === "pagi" ||
      stored === "siang" ||
      stored === "sore" ||
      stored === "malam"
    ) {
      return stored;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

export function saveSkyPreview(preview: SkyPreview): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.SKY_PREVIEW, preview);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredBgAnimation(): BgAnimationMode {
  if (!isBrowser()) return "on";
  try {
    return window.localStorage.getItem(KEYS.BG_ANIMATION) === "eco"
      ? "eco"
      : "on";
  } catch {
    return "on";
  }
}

export function saveBgAnimation(mode: BgAnimationMode): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.BG_ANIMATION, mode);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredLastMushafPage(): number {
  if (!isBrowser()) return 1;
  try {
    const raw = window.localStorage.getItem(KEYS.LAST_MUSHAF_PAGE);
    const num = Number(raw);
    if (Number.isInteger(num) && num >= 1 && num <= 604) return num;
    return 1;
  } catch {
    return 1;
  }
}

export function saveLastMushafPage(page: number): void {
  if (!isBrowser()) return;
  try {
    const clamped = Math.max(1, Math.min(604, Math.round(page)));
    window.localStorage.setItem(KEYS.LAST_MUSHAF_PAGE, String(clamped));
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function getStoredQari(): QariKey {
  if (!isBrowser()) return "05";
  try {
    const stored = window.localStorage.getItem(KEYS.QARI);
    if (stored && QARI_LIST.some((q) => q.id === stored)) {
      return stored as QariKey;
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

export function getStoredPreferredAyatQari(): QariKey {
  if (!isBrowser()) return "05";
  try {
    const stored = window.localStorage.getItem(KEYS.PREFERRED_AYAT_QARI);
    if (
      stored &&
      QARI_LIST.some((q) => q.id === stored && q.source === "equran")
    ) {
      return stored as QariKey;
    }
    return "05";
  } catch {
    return "05";
  }
}

export function savePreferredAyatQori(qari: QariKey): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.PREFERRED_AYAT_QARI, qari);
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
    const muadzinId =
      typeof parsed.muadzinId === "string" && parsed.muadzinId
        ? parsed.muadzinId
        : DEFAULT_MUADZIN_ID;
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
      muadzinId,
      adhanUrl: getAdhanUrlByMuadzinId(muadzinId),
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
