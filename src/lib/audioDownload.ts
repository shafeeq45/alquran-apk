export interface DownloadAudioResult {
  ok: boolean;
  filename: string;
  fallbackOpened: boolean;
}

export async function downloadSurahAudio(
  url: string,
  surahNumber: number,
  surahLatinName: string
): Promise<DownloadAudioResult> {
  const safeName = surahLatinName.replace(/[^a-zA-Z0-9-]+/g, "-");
  const filename = `BilalQuran-${String(surahNumber).padStart(3, "0")}-${safeName}.mp3`;

  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) throw new Error("Fetch failed");
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
    return { ok: true, filename, fallbackOpened: false };
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
    return { ok: false, filename, fallbackOpened: true };
  }
}
