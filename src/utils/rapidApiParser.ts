import { isSafeHttpUrl } from './videoUrl.ts';

export interface ParsedRapidMedia {
  title: string;
  author: string;
  durationSec: number | null;
  thumbnailUrl: string | null;
  hdUrl: string | null;
  sdUrl: string | null;
  audioUrl: string | null;
}

interface RawMediaItem {
  url?: unknown;
  download_url?: unknown;
  quality?: unknown;
  extension?: unknown;
  type?: unknown;
  is_audio?: unknown;
}

export function parseDurationValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const parts = trimmed.split(':').map((p) => Number(p));
    if (parts.length >= 2 && parts.length <= 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
      if (parts.length === 2) {
        return parts[0] * 60 + parts[1];
      }
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  return null;
}

function scoreVideoQuality(qualityRaw: string): number {
  const q = qualityRaw.toLowerCase();
  let score = 10;
  if (q.includes('no_watermark') || q.includes('no watermark') || q.includes('nowm')) score += 40;
  if (q.includes('watermark') && !q.includes('no_watermark') && !q.includes('no watermark')) score -= 35;
  if (q.includes('1080') || q.includes('full hd') || q.includes('fhd')) score += 30;
  else if (q.includes('720') || q.includes('hd')) score += 20;
  else if (q.includes('480')) score += 8;
  else if (q.includes('360') || q.includes('sd')) score += 5;
  return score;
}

export function parseRapidApiPayload(payload: unknown): ParsedRapidMedia | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as Record<string, unknown>;

  if (data.ok === false || data.error === true) return null;

  const title =
    (typeof data.title === 'string' && data.title.trim()) ||
    (typeof data.caption === 'string' && data.caption.trim()) ||
    '';

  const author =
    (typeof data.author === 'string' && data.author.trim()) ||
    (data.author && typeof data.author === 'object' && typeof (data.author as Record<string, unknown>).name === 'string'
      ? String((data.author as Record<string, unknown>).name).trim()
      : '') ||
    (data.music && typeof data.music === 'object' && typeof (data.music as Record<string, unknown>).author === 'string'
      ? String((data.music as Record<string, unknown>).author).trim()
      : '') ||
    '';

  const durationSec = parseDurationValue(data.duration);
  const thumbRaw = typeof data.thumbnail === 'string' ? data.thumbnail : null;
  const thumbnailUrl = thumbRaw && isSafeHttpUrl(thumbRaw) ? thumbRaw : null;

  let hdUrl: string | null = null;
  let sdUrl: string | null = null;
  let audioUrl: string | null = null;

  // Format A: Social Download All In One (`medias` array)
  if (Array.isArray(data.medias) && data.medias.length > 0) {
    const videos: { url: string; score: number }[] = [];
    for (const entry of data.medias as RawMediaItem[]) {
      if (!entry || typeof entry !== 'object') continue;
      const rawUrl =
        typeof entry.url === 'string'
          ? entry.url
          : typeof entry.download_url === 'string'
            ? entry.download_url
            : '';
      if (!rawUrl || !isSafeHttpUrl(rawUrl)) continue;

      const typeStr = typeof entry.type === 'string' ? entry.type.toLowerCase() : '';
      const extStr = typeof entry.extension === 'string' ? entry.extension.toLowerCase() : '';
      const qualityStr = typeof entry.quality === 'string' ? entry.quality : '';

      const isAudio =
        entry.is_audio === true ||
        typeStr === 'audio' ||
        extStr === 'mp3' ||
        extStr === 'm4a' ||
        qualityStr.toLowerCase() === 'audio';

      if (isAudio) {
        if (!audioUrl) audioUrl = rawUrl;
        continue;
      }

      if (typeStr === 'image' || extStr === 'jpg' || extStr === 'jpeg' || extStr === 'png' || extStr === 'webp') {
        continue;
      }

      videos.push({ url: rawUrl, score: scoreVideoQuality(qualityStr) });
    }

    videos.sort((a, b) => b.score - a.score);
    const nonWatermarked = videos.filter((v) => v.score >= 0);
    const candidates = nonWatermarked.length > 0 ? nonWatermarked : videos;
    const uniqueVideos: string[] = [];
    for (const v of candidates) {
      if (!uniqueVideos.includes(v.url)) uniqueVideos.push(v.url);
    }

    if (uniqueVideos.length >= 1) hdUrl = uniqueVideos[0];
    if (uniqueVideos.length >= 2) sdUrl = uniqueVideos[uniqueVideos.length - 1];
  }

  // Format B: Auto Download All In One (`download_url` / `music_url` / `items`)
  if (!hdUrl && typeof data.download_url === 'string' && isSafeHttpUrl(data.download_url)) {
    hdUrl = data.download_url;
  }
  if (!hdUrl && Array.isArray(data.items)) {
    for (const item of data.items as RawMediaItem[]) {
      if (!item || typeof item !== 'object') continue;
      const typeStr = typeof item.type === 'string' ? item.type.toLowerCase() : '';
      const candidate =
        typeof item.download_url === 'string'
          ? item.download_url
          : typeof item.url === 'string'
            ? item.url
            : '';
      if (typeStr === 'video' && candidate && isSafeHttpUrl(candidate)) {
        hdUrl = candidate;
        break;
      }
    }
  }
  if (!audioUrl && typeof data.music_url === 'string' && isSafeHttpUrl(data.music_url)) {
    audioUrl = data.music_url;
  }

  if (!hdUrl && !sdUrl && !audioUrl) return null;

  return {
    title,
    author,
    durationSec,
    thumbnailUrl,
    hdUrl,
    sdUrl: hdUrl && sdUrl && sdUrl !== hdUrl ? sdUrl : null,
    audioUrl,
  };
}
