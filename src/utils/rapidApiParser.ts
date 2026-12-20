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
  link?: unknown;
  quality?: unknown;
  label?: unknown;
  extension?: unknown;
  ext?: unknown;
  type?: unknown;
  is_audio?: unknown;
  video_available?: unknown;
  audio_available?: unknown;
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

function extractAuthorName(data: Record<string, unknown>): string {
  if (typeof data.author === 'string' && data.author.trim()) {
    return data.author.trim();
  }
  if (data.author && typeof data.author === 'object') {
    const a = data.author as Record<string, unknown>;
    if (typeof a.full_name === 'string' && a.full_name.trim()) return a.full_name.trim();
    if (typeof a.name === 'string' && a.name.trim()) return a.name.trim();
    if (typeof a.nickname === 'string' && a.nickname.trim()) return a.nickname.trim();
    if (typeof a.username === 'string' && a.username.trim()) return `@${a.username.trim().replace(/^@/, '')}`;
    if (typeof a.unique_id === 'string' && a.unique_id.trim()) return `@${a.unique_id.trim().replace(/^@/, '')}`;
  }
  if (data.owner && typeof data.owner === 'object') {
    const o = data.owner as Record<string, unknown>;
    if (typeof o.full_name === 'string' && o.full_name.trim()) return o.full_name.trim();
    if (typeof o.username === 'string' && o.username.trim()) return `@${o.username.trim().replace(/^@/, '')}`;
  }
  if (data.music && typeof data.music === 'object') {
    const m = data.music as Record<string, unknown>;
    if (typeof m.author === 'string' && m.author.trim()) return m.author.trim();
  }
  return '';
}

function unwrapPayload(root: Record<string, unknown>): Record<string, unknown> {
  // Some RapidAPI wrappers return { status, code, data: { medias: [...] } }
  const candidates = [root.data, root.result];
  for (const cand of candidates) {
    if (cand && typeof cand === 'object' && !Array.isArray(cand)) {
      const inner = cand as Record<string, unknown>;
      if (
        Array.isArray(inner.medias) ||
        Array.isArray(inner.links) ||
        Array.isArray(inner.items) ||
        typeof inner.download_url === 'string' ||
        typeof inner.video_url === 'string' ||
        typeof inner.hdplay === 'string' ||
        typeof inner.play === 'string'
      ) {
        return inner;
      }
    }
  }
  return root;
}

export function parseRapidApiPayload(payload: unknown): ParsedRapidMedia | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;

  if (root.ok === false || root.error === true) return null;
  if (typeof root.error === 'string' && root.error.trim().length > 0 && !root.medias && !root.data) {
    return null;
  }

  const data = unwrapPayload(root);

  const title =
    (typeof data.title === 'string' && data.title.trim()) ||
    (typeof data.caption === 'string' && data.caption.trim()) ||
    (typeof root.title === 'string' && root.title.trim()) ||
    '';

  const author = extractAuthorName(data) || extractAuthorName(root);
  const durationSec = parseDurationValue(data.duration ?? root.duration);

  const thumbRaw =
    (typeof data.thumbnail === 'string' && data.thumbnail) ||
    (typeof data.cover === 'string' && data.cover) ||
    (typeof data.origin_cover === 'string' && data.origin_cover) ||
    (typeof root.thumbnail === 'string' && root.thumbnail) ||
    null;
  const thumbnailUrl = thumbRaw && isSafeHttpUrl(thumbRaw) ? thumbRaw : null;

  let hdUrl: string | null = null;
  let sdUrl: string | null = null;
  let audioUrl: string | null = null;

  const listCandidate = Array.isArray(data.medias)
    ? data.medias
    : Array.isArray(data.links)
      ? data.links
      : null;

  // Format A: `medias` / `links` array (supports both flat and wrapped RapidAPI responses)
  if (listCandidate && listCandidate.length > 0) {
    const videos: { url: string; score: number }[] = [];
    for (const entry of listCandidate as RawMediaItem[]) {
      if (!entry || typeof entry !== 'object') continue;
      const rawUrl =
        typeof entry.url === 'string'
          ? entry.url
          : typeof entry.download_url === 'string'
            ? entry.download_url
            : typeof entry.link === 'string'
              ? entry.link
              : '';
      if (!rawUrl || !isSafeHttpUrl(rawUrl)) continue;

      const typeStr = typeof entry.type === 'string' ? entry.type.toLowerCase() : '';
      const extStr =
        typeof entry.extension === 'string'
          ? entry.extension.toLowerCase()
          : typeof entry.ext === 'string'
            ? entry.ext.toLowerCase()
            : '';
      const qualityStr =
        typeof entry.quality === 'string'
          ? entry.quality
          : typeof entry.label === 'string'
            ? entry.label
            : '';

      const isAudio =
        entry.is_audio === true ||
        entry.video_available === false ||
        typeStr === 'audio' ||
        extStr === 'mp3' ||
        extStr === 'm4a' ||
        qualityStr.toLowerCase() === 'audio';

      if (isAudio) {
        if (!audioUrl) audioUrl = rawUrl;
        continue;
      }

      if (
        typeStr === 'image' ||
        typeStr === 'photo' ||
        extStr === 'jpg' ||
        extStr === 'jpeg' ||
        extStr === 'png' ||
        extStr === 'webp'
      ) {
        continue;
      }

      let score = scoreVideoQuality(qualityStr);
      if (entry.audio_available === true) score += 15;
      videos.push({ url: rawUrl, score });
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

  // Format B: direct flat URL fields (`download_url`, `video_url`, `hdplay`, `play`, `items`)
  const directVideoField =
    (typeof data.hdplay === 'string' && data.hdplay) ||
    (typeof data.download_url === 'string' && data.download_url) ||
    (typeof data.video_url === 'string' && data.video_url) ||
    (typeof data.play === 'string' && data.play) ||
    null;

  if (!hdUrl && directVideoField && isSafeHttpUrl(directVideoField)) {
    hdUrl = directVideoField;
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
      if ((typeStr === 'video' || typeStr === 'reel') && candidate && isSafeHttpUrl(candidate)) {
        hdUrl = candidate;
        break;
      }
    }
  }

  const directAudioField =
    (typeof data.music_url === 'string' && data.music_url) ||
    (typeof data.music === 'string' && data.music) ||
    (typeof data.audio_url === 'string' && data.audio_url) ||
    null;
  if (!audioUrl && directAudioField && isSafeHttpUrl(directAudioField)) {
    audioUrl = directAudioField;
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
