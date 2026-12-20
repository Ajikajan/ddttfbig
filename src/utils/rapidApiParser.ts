import { isSafeHttpUrl } from './videoUrl.ts';

export interface ParsedVideoCandidate {
  url: string;
  qualityLabel: string;
  ext: string;
  sizeBytes: number | null;
  hasAudio: boolean;
}

export interface ParsedRapidMedia {
  title: string;
  author: string;
  durationSec: number | null;
  thumbnailUrl: string | null;
  hd: ParsedVideoCandidate | null;
  sd: ParsedVideoCandidate | null;
  saver: ParsedVideoCandidate | null;
  audioUrl: string | null;
  audioSizeBytes: number | null;
  audioExt: string;
  // Convenience aliases
  hdUrl: string | null;
  sdUrl: string | null;
  saverUrl: string | null;
  // Secret-safe metadata summary when zero video items were matched
  rawMediaSummary?: string;
}

interface RawMediaItem {
  url?: unknown;
  download_url?: unknown;
  link?: unknown;
  src?: unknown;
  quality?: unknown;
  label?: unknown;
  resolution?: unknown;
  extension?: unknown;
  ext?: unknown;
  mimeType?: unknown;
  mime_type?: unknown;
  type?: unknown;
  media_type?: unknown;
  is_audio?: unknown;
  video_available?: unknown;
  audio_available?: unknown;
  size?: unknown;
  data_size?: unknown;
  filesize?: unknown;
  contentLength?: unknown;
  height?: unknown;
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

function parseSizeBytes(item: RawMediaItem): number | null {
  const candidates = [item.size, item.data_size, item.filesize, item.contentLength];
  for (const raw of candidates) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return raw;
    }
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      const n = Number(raw.trim());
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}

function parseResolutionLabel(qualityRaw: string, heightRaw: unknown): string {
  const match = qualityRaw.match(/(\d{3,4})\s*p/i);
  if (match) return `${match[1]}p`;
  if (typeof heightRaw === 'number' && heightRaw >= 144 && heightRaw <= 4320) {
    return `${heightRaw}p`;
  }
  const q = qualityRaw.toLowerCase();
  if (q.includes('1080') || q.includes('full hd') || q.includes('fhd')) return '1080p';
  if (q.includes('720')) return '720p';
  if (q.includes('540')) return '540p';
  if (q.includes('480')) return '480p';
  if (q.includes('360')) return '360p';
  if (q.includes('240')) return '240p';
  if (q.includes('hd')) return 'HD';
  if (q.includes('sd')) return 'SD';
  return '';
}

function scoreVideoQuality(
  qualityRaw: string,
  heightRaw: unknown,
  audioAvailable: unknown,
  mimeOrExt: string
): number {
  const q = qualityRaw.toLowerCase();
  let score = 20;

  // Strongly prefer combined video+audio MP4 streams (so the downloaded video has sound!)
  if (audioAvailable === true) score += 60;
  if (audioAvailable === false) score -= 25;

  if (q.includes('no_watermark') || q.includes('no watermark') || q.includes('nowm')) score += 40;
  if (q.includes('watermark') && !q.includes('no_watermark') && !q.includes('no watermark')) score -= 45;

  if (mimeOrExt.includes('mp4')) score += 10;

  const height =
    typeof heightRaw === 'number' && Number.isFinite(heightRaw)
      ? heightRaw
      : Number(q.match(/(\d{3,4})\s*p/)?.[1] || 0);

  if (height >= 1080 || q.includes('full hd') || q.includes('fhd')) score += 35;
  else if (height >= 720 || q.includes('hd')) score += 25;
  else if (height >= 480) score += 12;
  else if (height >= 360 || q.includes('sd')) score += 6;
  else if (height > 0) score += 2;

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
  const candidates = [root.data, root.result];
  for (const cand of candidates) {
    if (cand && typeof cand === 'object' && !Array.isArray(cand)) {
      const inner = cand as Record<string, unknown>;
      if (
        Array.isArray(inner.medias) ||
        Array.isArray(inner.links) ||
        Array.isArray(inner.videos) ||
        Array.isArray(inner.formats) ||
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

function isAudioOnlyEntry(
  item: RawMediaItem,
  typeStr: string,
  extStr: string,
  mimeStr: string,
  qualityStr: string,
  rawUrl: string
): boolean {
  const audioExts = new Set(['mp3', 'm4a', 'ogg', 'wav', 'aac', 'opus', 'flac']);
  const videoExts = new Set(['mp4', 'mov', 'webm', 'mkv']);

  if (audioExts.has(extStr)) return true;
  if (mimeStr.startsWith('audio/')) return true;

  const qLower = qualityStr.toLowerCase();
  const hasExplicitVideoMarker =
    typeStr === 'video' ||
    typeStr === 'reel' ||
    videoExts.has(extStr) ||
    mimeStr.startsWith('video/') ||
    /\.mp4(\?|$)/i.test(rawUrl);

  // Some APIs set is_audio:true or video_available:false on video MP4 items that contain audio
  if (hasExplicitVideoMarker) {
    return false;
  }

  if (typeStr === 'audio') return true;
  if (item.is_audio === true) return true;

  const hasVideoHint =
    /\b(1080|720|540|480|360|240)p?\b/.test(qLower) ||
    qLower.includes('hd') ||
    qLower.includes('sd') ||
    qLower.includes('video') ||
    qLower.includes('watermark');

  if (hasVideoHint) {
    return false;
  }

  if (qLower.includes('audio') || qLower.includes('mp3') || item.video_available === false) {
    return true;
  }

  return false;
}

function isImageOnlyEntry(
  typeStr: string,
  extStr: string,
  mimeStr: string,
  rawUrl: string
): boolean {
  const imageExts = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
  if (typeStr === 'image' || typeStr === 'photo' || typeStr === 'thumbnail') return true;
  if (imageExts.has(extStr)) return true;
  if (mimeStr.startsWith('image/')) return true;
  if (/\.(jpg|jpeg|png|webp)(\?|$)/i.test(rawUrl) && typeStr !== 'video') return true;
  return false;
}

export function parseRapidApiPayload(payload: unknown): ParsedRapidMedia | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;

  if (root.ok === false || root.error === true) return null;
  if (
    typeof root.error === 'string' &&
    root.error.trim().length > 0 &&
    !root.medias &&
    !root.data &&
    !root.links
  ) {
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

  let hd: ParsedVideoCandidate | null = null;
  let sd: ParsedVideoCandidate | null = null;
  let saver: ParsedVideoCandidate | null = null;
  let audioUrl: string | null = null;
  let audioSizeBytes: number | null = null;
  let audioExt = 'mp3';
  const summaryParts: string[] = [];

  const listCandidate = Array.isArray(data.medias)
    ? data.medias
    : Array.isArray(data.links)
      ? data.links
      : Array.isArray(data.videos)
        ? data.videos
        : Array.isArray(data.formats)
          ? data.formats
          : null;

  if (listCandidate && listCandidate.length > 0) {
    const videos: { candidate: ParsedVideoCandidate; score: number; watermarked: boolean }[] = [];

    for (const entry of listCandidate as RawMediaItem[]) {
      if (!entry || typeof entry !== 'object') continue;
      const rawUrl =
        typeof entry.url === 'string'
          ? entry.url
          : typeof entry.download_url === 'string'
            ? entry.download_url
            : typeof entry.link === 'string'
              ? entry.link
              : typeof entry.src === 'string'
                ? entry.src
                : '';
      if (!rawUrl || !isSafeHttpUrl(rawUrl)) continue;

      const typeStr =
        typeof entry.type === 'string'
          ? entry.type.toLowerCase()
          : typeof entry.media_type === 'string'
            ? entry.media_type.toLowerCase()
            : '';
      const extStr =
        typeof entry.extension === 'string'
          ? entry.extension.toLowerCase().replace(/^\./, '')
          : typeof entry.ext === 'string'
            ? entry.ext.toLowerCase().replace(/^\./, '')
            : '';
      const mimeStr =
        typeof entry.mimeType === 'string'
          ? entry.mimeType.toLowerCase()
          : typeof entry.mime_type === 'string'
            ? entry.mime_type.toLowerCase()
            : '';
      const qualityStr =
        typeof entry.quality === 'string'
          ? entry.quality
          : typeof entry.label === 'string'
            ? entry.label
            : typeof entry.resolution === 'string'
              ? entry.resolution
              : '';

      if (summaryParts.length < 6) {
        const flags: string[] = [];
        if (entry.is_audio === true) flags.push('is_audio=true');
        if (entry.video_available === false) flags.push('video=false');
        if (entry.audio_available === false) flags.push('audio=false');
        summaryParts.push(
          `${typeStr || '-'}/${extStr || '-'}/${qualityStr.slice(0, 16) || '-'}${flags.length ? `(${flags.join(',')})` : ''}`
        );
      }

      if (isImageOnlyEntry(typeStr, extStr, mimeStr, rawUrl)) {
        continue;
      }

      if (isAudioOnlyEntry(entry, typeStr, extStr, mimeStr, qualityStr, rawUrl)) {
        const candidateExt = extStr === 'm4a' || mimeStr.includes('mp4') ? 'm4a' : 'mp3';
        // Prefer real MP3 over other audio containers when multiple exist
        if (!audioUrl || (audioExt !== 'mp3' && candidateExt === 'mp3')) {
          audioUrl = rawUrl;
          audioExt = candidateExt;
          audioSizeBytes = parseSizeBytes(entry);
        }
        continue;
      }

      const qLower = qualityStr.toLowerCase();
      const watermarked =
        qLower.includes('watermark') &&
        !qLower.includes('no_watermark') &&
        !qLower.includes('no watermark');

      const score = scoreVideoQuality(
        qualityStr,
        entry.height,
        entry.audio_available,
        `${extStr} ${mimeStr}`
      );
      const resLabel = parseResolutionLabel(qualityStr, entry.height);
      const ext = extStr === 'webm' || extStr === 'mov' ? extStr : 'mp4';

      videos.push({
        candidate: {
          url: rawUrl,
          qualityLabel: resLabel,
          ext,
          sizeBytes: parseSizeBytes(entry),
          hasAudio: entry.audio_available !== false,
        },
        score,
        watermarked,
      });
    }

    // Prefer non-watermarked & combined video+audio streams first
    const nonWatermarked = videos.filter((v) => !v.watermarked);
    const wmFiltered = nonWatermarked.length > 0 ? nonWatermarked : videos;
    const withAudio = wmFiltered.filter((v) => v.candidate.hasAudio);
    const pool = withAudio.length > 0 ? withAudio : wmFiltered;

    pool.sort((a, b) => b.score - a.score);

    const unique: ParsedVideoCandidate[] = [];
    for (const entry of pool) {
      if (!unique.some((u) => u.url === entry.candidate.url)) {
        unique.push(entry.candidate);
      }
    }

    if (unique.length >= 1) hd = unique[0];
    if (unique.length === 2) {
      sd = unique[1];
    } else if (unique.length >= 3) {
      sd = unique[Math.floor((unique.length - 1) / 2)];
      saver = unique[unique.length - 1];
    }
  }

  // Format B: direct flat URL fields (`hdplay`, `download_url`, `video_url`, `play`, `items`)
  const directVideoField =
    (typeof data.hdplay === 'string' && data.hdplay) ||
    (typeof data.download_url === 'string' && data.download_url) ||
    (typeof data.video_url === 'string' && data.video_url) ||
    (typeof data.play === 'string' && data.play) ||
    null;

  if (!hd && directVideoField && isSafeHttpUrl(directVideoField)) {
    hd = {
      url: directVideoField,
      qualityLabel: 'HD',
      ext: 'mp4',
      sizeBytes: null,
      hasAudio: true,
    };
  }

  if (!hd && Array.isArray(data.items)) {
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
        hd = {
          url: candidate,
          qualityLabel: 'HD',
          ext: 'mp4',
          sizeBytes: parseSizeBytes(item),
          hasAudio: true,
        };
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
    audioExt = 'mp3';
  }

  if (!hd && !sd && !saver && !audioUrl) return null;

  const rawMediaSummary =
    !hd && !sd && !saver && summaryParts.length > 0
      ? summaryParts.join(', ')
      : undefined;

  return {
    title,
    author,
    durationSec,
    thumbnailUrl,
    hd,
    sd: sd && (!hd || sd.url !== hd.url) ? sd : null,
    saver: saver && (!hd || saver.url !== hd.url) && (!sd || saver.url !== sd.url) ? saver : null,
    audioUrl,
    audioSizeBytes,
    audioExt,
    hdUrl: hd?.url ?? null,
    sdUrl: sd && (!hd || sd.url !== hd.url) ? sd.url : null,
    saverUrl:
      saver && (!hd || saver.url !== hd.url) && (!sd || saver.url !== sd.url) ? saver.url : null,
    rawMediaSummary,
  };
}
