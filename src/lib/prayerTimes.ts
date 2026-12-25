export type PrayerKey = "subuh" | "dzuhur" | "ashar" | "maghrib" | "isya";

export interface PrayerSchedule {
  date: string; // YYYY-MM-DD
  tanggalLabel: string;
  lokasi: string;
  imsak: string; // HH:MM
  subuh: string;
  terbit: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  source: "myquran" | "aladhan";
}

export interface CityOption {
  id: string;
  lokasi: string;
}

export interface PrayerLocation {
  id: string; // myquran city id, or "gps"
  name: string;
  lat?: number;
  lon?: number;
}

export const DEFAULT_LOCATION: PrayerLocation = {
  id: "1434",
  name: "KOTA SURAKARTA",
  lat: -7.5755,
  lon: 110.8243,
};

export function getIndonesianTimeZone(
  locationName: string,
  lon?: number
): string {
  const upper = locationName.toUpperCase();
  if (
    upper.includes("PAPUA") ||
    upper.includes("MALUKU") ||
    upper.includes("TERNATE") ||
    upper.includes("AMBON") ||
    upper.includes("JAYAPURA") ||
    upper.includes("SORONG") ||
    upper.includes("MANOKWARI") ||
    upper.includes("MERAUKE") ||
    (typeof lon === "number" && lon >= 127)
  ) {
    return "Asia/Jayapura";
  }
  if (
    upper.includes("BALI") ||
    upper.includes("DENPASAR") ||
    upper.includes("MATARAM") ||
    upper.includes("LOMBOK") ||
    upper.includes("SUMBAWA") ||
    upper.includes("KUPANG") ||
    upper.includes("NTT") ||
    upper.includes("NTB") ||
    upper.includes("MAKASSAR") ||
    upper.includes("MANADO") ||
    upper.includes("PALU") ||
    upper.includes("KENDARI") ||
    upper.includes("GORONTALO") ||
    upper.includes("BANJARMASIN") ||
    upper.includes("SAMARINDA") ||
    upper.includes("BALIKPAPAN") ||
    upper.includes("TARAKAN") ||
    upper.includes("PONTIANAK") === false &&
      (upper.includes("KALIMANTAN SELATAN") ||
        upper.includes("KALIMANTAN TIMUR") ||
        upper.includes("KALIMANTAN UTARA") ||
        upper.includes("SULAWESI")) ||
    (typeof lon === "number" && lon >= 114.5 && lon < 127)
  ) {
    return "Asia/Makassar";
  }
  return "Asia/Jakarta";
}

export function getClockPartsInTimeZone(
  date: Date,
  timeZone: string
): { hour: number; minute: number; second: number; formatted: string } {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? 0);
    const hour = get("hour") % 24;
    const minute = get("minute");
    const second = get("second");
    return {
      hour,
      minute,
      second,
      formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(
        2,
        "0"
      )}:${String(second).padStart(2, "0")}`,
    };
  } catch {
    const hour = date.getHours();
    const minute = date.getMinutes();
    const second = date.getSeconds();
    return {
      hour,
      minute,
      second,
      formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(
        2,
        "0"
      )}:${String(second).padStart(2, "0")}`,
    };
  }
}

export interface MuadzinOption {
  id: string;
  name: string;
  url: string;
}

// Daftar muadzin terverifikasi (HTTP 200, content-type: audio/mpeg)
export const ADHAN_MUADZIN_LIST: MuadzinOption[] = [
  {
    id: "m1",
    name: "Muadzin 1 (Makkah / Al-Haram)",
    url: "https://cdn.aladhan.com/audio/adhans/a1.mp3",
  },
  {
    id: "m2",
    name: "Muadzin 2 (Madinah / Al-Nabawi)",
    url: "https://cdn.aladhan.com/audio/adhans/a2.mp3",
  },
  {
    id: "m3",
    name: "Muadzin 3 (Klasik Merdu)",
    url: "https://cdn.aladhan.com/audio/adhans/a3.mp3",
  },
  {
    id: "m4",
    name: "Muadzin 4 (Khidmat Panjang)",
    url: "https://cdn.aladhan.com/audio/adhans/a4.mp3",
  },
];

export const DEFAULT_MUADZIN_ID = "m1";

// URL audio adzan default (mudah diganti di satu tempat)
export const DEFAULT_ADHAN_AUDIO_URL = ADHAN_MUADZIN_LIST[0].url;

export function getAdhanUrlByMuadzinId(muadzinId?: string): string {
  const found = ADHAN_MUADZIN_LIST.find((m) => m.id === muadzinId);
  return found ? found.url : DEFAULT_ADHAN_AUDIO_URL;
}

export const PRAYER_LABELS: { key: PrayerKey; label: string }[] = [
  { key: "subuh", label: "Subuh" },
  { key: "dzuhur", label: "Dzuhur" },
  { key: "ashar", label: "Ashar" },
  { key: "maghrib", label: "Maghrib" },
  { key: "isya", label: "Isya" },
];

const MYQURAN_BASE = "https://api.myquran.com/v2/sholat";

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatGregorianDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatHijriDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

/**
 * Menggeser string waktu "HH:MM" sebanyak `offsetMinutes` (-5 s/d +5).
 */
export function applyTimeOffset(timeStr: string, offsetMinutes: number): string {
  const clean = timeStr.slice(0, 5);
  const [hStr, mStr] = clean.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return clean;

  const total = (h * 60 + m + offsetMinutes + 1440) % 1440;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

export function timeStringToDate(baseDate: Date, timeStr: string): Date {
  const [hStr, mStr] = timeStr.slice(0, 5).split(":");
  const result = new Date(baseDate);
  result.setHours(Number(hStr) || 0, Number(mStr) || 0, 0, 0);
  return result;
}

export interface NextPrayerInfo {
  key: PrayerKey;
  label: string;
  time: string;
  remainingMs: number;
  isTomorrow: boolean;
}

export function getNextPrayer(
  now: Date,
  schedule: PrayerSchedule,
  offsetMinutes: number
): NextPrayerInfo {
  for (const item of PRAYER_LABELS) {
    const adjusted = applyTimeOffset(schedule[item.key], offsetMinutes);
    const target = timeStringToDate(now, adjusted);
    if (target.getTime() > now.getTime()) {
      return {
        key: item.key,
        label: item.label,
        time: adjusted,
        remainingMs: target.getTime() - now.getTime(),
        isTomorrow: false,
      };
    }
  }

  // Setelah Isya: hitung mundur ke Subuh besok
  const subuhAdjusted = applyTimeOffset(schedule.subuh, offsetMinutes);
  const tomorrowSubuh = timeStringToDate(now, subuhAdjusted);
  tomorrowSubuh.setDate(tomorrowSubuh.getDate() + 1);

  return {
    key: "subuh",
    label: "Subuh",
    time: subuhAdjusted,
    remainingMs: Math.max(0, tomorrowSubuh.getTime() - now.getTime()),
    isTomorrow: true,
  };
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(
    2,
    "0"
  )}:${String(secs).padStart(2, "0")}`;
}

export async function searchIndonesianCities(
  keyword: string
): Promise<CityOption[]> {
  const q = keyword.trim();
  if (q.length < 2) return [];

  const res = await fetch(
    `${MYQURAN_BASE}/kota/cari/${encodeURIComponent(q)}`
  );
  if (!res.ok) {
    throw new Error("Gagal mencari daftar kota.");
  }
  const json = (await res.json()) as {
    status: boolean;
    data?: CityOption[];
  };
  return Array.isArray(json.data) ? json.data : [];
}

export async function fetchPrayerScheduleByCityId(
  cityId: string,
  date: Date
): Promise<PrayerSchedule> {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  const res = await fetch(`${MYQURAN_BASE}/jadwal/${cityId}/${y}/${m}/${d}`);
  if (!res.ok) {
    throw new Error(`Gagal memuat jadwal sholat (${res.status}).`);
  }
  const json = (await res.json()) as {
    status: boolean;
    data?: {
      lokasi: string;
      jadwal: {
        tanggal: string;
        imsak: string;
        subuh: string;
        terbit: string;
        dzuhur: string;
        ashar: string;
        maghrib: string;
        isya: string;
        date: string;
      };
    };
  };

  if (!json.status || !json.data?.jadwal) {
    throw new Error("Data jadwal sholat tidak tersedia.");
  }

  const j = json.data.jadwal;
  return {
    date: j.date || formatLocalDateKey(date),
    tanggalLabel: j.tanggal,
    lokasi: json.data.lokasi,
    imsak: j.imsak,
    subuh: j.subuh,
    terbit: j.terbit,
    dzuhur: j.dzuhur,
    ashar: j.ashar,
    maghrib: j.maghrib,
    isya: j.isya,
    source: "myquran",
  };
}

export async function fetchPrayerScheduleByCoords(
  lat: number,
  lon: number,
  date: Date
): Promise<{ location: PrayerLocation; schedule: PrayerSchedule }> {
  // 1. Coba reverse-geocode nama kota lalu cocokkan ke Kemenag (myquran.com)
  let detectedCityName = "Lokasi GPS";
  try {
    const geoRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=id`
    );
    if (geoRes.ok) {
      const geo = (await geoRes.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
      };
      const candidate = (geo.city || geo.locality || "").trim();
      if (candidate) {
        detectedCityName = candidate;
        const cleaned = candidate
          .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, "")
          .trim();
        const matches = await searchIndonesianCities(cleaned);
        if (matches.length > 0) {
          const best = matches[0];
          const schedule = await fetchPrayerScheduleByCityId(best.id, date);
          return {
            location: { id: best.id, name: best.lokasi, lat, lon },
            schedule,
          };
        }
      }
    }
  } catch {
    // Lanjut ke fallback Aladhan method=20 (Kemenag RI)
  }

  // 2. Fallback: Aladhan API dengan metode 20 (Kementerian Agama RI)
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();

  const res = await fetch(
    `https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=${lat}&longitude=${lon}&method=20`
  );
  if (!res.ok) {
    throw new Error("Gagal mengambil jadwal sholat berdasarkan GPS.");
  }
  const json = (await res.json()) as {
    code: number;
    data?: {
      timings: {
        Imsak: string;
        Fajr: string;
        Sunrise: string;
        Dhuhr: string;
        Asr: string;
        Maghrib: string;
        Isha: string;
      };
    };
  };

  const t = json.data?.timings;
  if (!t) {
    throw new Error("Data jadwal GPS tidak valid.");
  }

  const stripTz = (val: string) => val.slice(0, 5);
  return {
    location: { id: "gps", name: detectedCityName, lat, lon },
    schedule: {
      date: formatLocalDateKey(date),
      tanggalLabel: formatGregorianDate(date),
      lokasi: detectedCityName,
      imsak: stripTz(t.Imsak),
      subuh: stripTz(t.Fajr),
      terbit: stripTz(t.Sunrise),
      dzuhur: stripTz(t.Dhuhr),
      ashar: stripTz(t.Asr),
      maghrib: stripTz(t.Maghrib),
      isya: stripTz(t.Isha),
      source: "aladhan",
    },
  };
}
