import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import type { PlatformId } from '../src/utils/videoUrl.ts';
import {
  isBlockedIpOrLocalhost,
  isSafeHttpUrl,
  sanitizeFilename,
} from '../src/utils/videoUrl.ts';
import type { ExtractedVideoResult, VideoFormatOption } from '../src/types/video.ts';
import { parseRapidApiPayload } from '../src/utils/rapidApiParser.ts';
import { createSignedDownloadPath } from './signedDownload.ts';

export interface StoredMediaEntry {
  url: string;
  filename: string;
  kind: 'video' | 'audio' | 'image';
  contentTypeHint: string;
  referer?: string;
  createdAt: number;
}

const MAX_STORE_ENTRIES = 200;
const STORE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 14000;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const mediaStore = new Map<string, StoredMediaEntry>();

function pruneMediaStore(): void {
  const now = Date.now();
  for (const [key, entry] of mediaStore.entries()) {
    if (now - entry.createdAt > STORE_TTL_MS) {
      mediaStore.delete(key);
    }
  }
  while (mediaStore.size > MAX_STORE_ENTRIES) {
    const oldest = mediaStore.keys().next().value;
    if (!oldest) break;
    mediaStore.delete(oldest);
  }
}

export function registerMediaTarget(entry: Omit<StoredMediaEntry, 'createdAt'>): string {
  pruneMediaStore();
  const token = crypto.randomBytes(18).toString('base64url');
  mediaStore.set(token, {
    ...entry,
    createdAt: Date.now(),
  });
  return token;
}

export function getMediaTarget(token: string): StoredMediaEntry | null {
  pruneMediaStore();
  if (!token || token.length > 64) return null;
  const entry = mediaStore.get(token);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > STORE_TTL_MS) {
    mediaStore.delete(token);
    return null;
  }
  return entry;
}

function isPrivateIpAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    return isBlockedIpOrLocalhost(address);
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isBlockedIpOrLocalhost(lower.slice(7));
    }
  }
  return false;
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  if (!isSafeHttpUrl(rawUrl)) {
    throw new Error('Alamat tautan tidak diizinkan.');
  }
  const parsed = new URL(rawUrl);
  const cleanHost = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost)) {
    if (isPrivateIpAddress(cleanHost)) {
      throw new Error('Alamat tujuan tidak diizinkan.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(cleanHost, { all: true });
    if (records.length === 0) {
      throw new Error('Domain video tidak ditemukan.');
    }
    for (const record of records) {
      if (isPrivateIpAddress(record.address)) {
        throw new Error('Alamat tujuan tidak diizinkan.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'Alamat tujuan tidak diizinkan.') {
      throw err;
    }
    throw new Error('Gagal menghubungi server video. Periksa koneksi internet atau coba lagi nanti.');
  }

  return parsed;
}

export async function safeFetch(
  rawUrl: string,
  init: RequestInit = {},
  maxRedirects = 4,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeRemoteUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl, {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: currentUrl };
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: currentUrl };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Terlalu banyak pengalihan alamat dari server video.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
}

function unescapeJsonUrl(raw: string): string {
  return raw
    .replace(/\\\//g, '/')
    .replace(/\\u0025/g, '%')
    .replace(/\\u0026/g, '&')
    .replace(/\\u003C/gi, '<')
    .replace(/\\u003E/gi, '>')
    .replace(/\\u003D/gi, '=')
    .replace(/\\u002F/gi, '/')
    .replace(/&amp;/g, '&');
}

function readMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match ? decodeHtmlEntities(match[1]) : null;
}

export type ExtractMode = 'proxy' | 'direct';

function buildResult(params: {
  platform: PlatformId;
  sourceUrl: string;
  title: string;
  author: string;
  durationSec: number | null;
  thumbnailUrl: string | null;
  hdUrl?: string | null;
  hdLabel?: string;
  hdExt?: string;
  hdSize?: number | null;
  sdUrl?: string | null;
  sdLabel?: string;
  sdExt?: string;
  sdSize?: number | null;
  saverUrl?: string | null;
  saverLabel?: string;
  saverExt?: string;
  saverSize?: number | null;
  audioUrl?: string | null;
  audioExt?: string;
  audioSize?: number | null;
  referer?: string;
  note?: string;
  mode?: ExtractMode;
}): ExtractedVideoResult {
  const mode: ExtractMode = params.mode ?? 'proxy';
  const title = params.title.trim() || `Video ${params.platform}`;
  const formats: VideoFormatOption[] = [];

  if (params.hdUrl && isSafeHttpUrl(params.hdUrl)) {
    const ext = params.hdExt || 'mp4';
    const proxyDownloadPath =
      mode === 'direct'
        ? createSignedDownloadPath({
            url: params.hdUrl,
            title: `${title}-HD`,
            platform: params.platform,
            ext,
            kind: 'video',
            referer: params.referer,
          }) ?? undefined
        : undefined;
    const downloadPath =
      mode === 'direct'
        ? params.hdUrl
        : `/api/download/${registerMediaTarget({
            url: params.hdUrl,
            filename: sanitizeFilename(`${title}-HD`, params.platform, ext),
            kind: 'video',
            contentTypeHint: ext === 'webm' ? 'video/webm' : 'video/mp4',
            referer: params.referer,
          })}`;
    const resSuffix = params.hdLabel && params.hdLabel !== 'HD' ? ` · ${params.hdLabel}` : '';
    formats.push({
      id: 'hd',
      kind: 'hd',
      label: `Video HD (Jernih)${resSuffix}`,
      sublabel: 'Tanpa watermark · Kualitas terbaik',
      ext,
      sizeBytes: params.hdSize ?? null,
      watermarkFree: true,
      downloadPath,
      proxyDownloadPath,
      directDownload: mode === 'direct',
    });
  }

  if (params.sdUrl && isSafeHttpUrl(params.sdUrl)) {
    const ext = params.sdExt || 'mp4';
    const proxyDownloadPath =
      mode === 'direct'
        ? createSignedDownloadPath({
            url: params.sdUrl,
            title: `${title}-Standar`,
            platform: params.platform,
            ext,
            kind: 'video',
            referer: params.referer,
          }) ?? undefined
        : undefined;
    const downloadPath =
      mode === 'direct'
        ? params.sdUrl
        : `/api/download/${registerMediaTarget({
            url: params.sdUrl,
            filename: sanitizeFilename(`${title}-Standar`, params.platform, ext),
            kind: 'video',
            contentTypeHint: ext === 'webm' ? 'video/webm' : 'video/mp4',
            referer: params.referer,
          })}`;
    const resSuffix = params.sdLabel ? ` · ${params.sdLabel}` : '';
    formats.push({
      id: 'sd',
      kind: 'sd',
      label: (params.saverUrl ? 'Video Standar' : 'Video Standar (Hemat Kuota)') + resSuffix,
      sublabel: 'Tanpa watermark · Seimbang & cepat',
      ext,
      sizeBytes: params.sdSize ?? null,
      watermarkFree: true,
      downloadPath,
      proxyDownloadPath,
      directDownload: mode === 'direct',
    });
  }

  if (params.saverUrl && isSafeHttpUrl(params.saverUrl)) {
    const ext = params.saverExt || 'mp4';
    const proxyDownloadPath =
      mode === 'direct'
        ? createSignedDownloadPath({
            url: params.saverUrl,
            title: `${title}-Hemat`,
            platform: params.platform,
            ext,
            kind: 'video',
            referer: params.referer,
          }) ?? undefined
        : undefined;
    const downloadPath =
      mode === 'direct'
        ? params.saverUrl
        : `/api/download/${registerMediaTarget({
            url: params.saverUrl,
            filename: sanitizeFilename(`${title}-Hemat`, params.platform, ext),
            kind: 'video',
            contentTypeHint: ext === 'webm' ? 'video/webm' : 'video/mp4',
            referer: params.referer,
          })}`;
    const resSuffix = params.saverLabel ? ` · ${params.saverLabel}` : '';
    formats.push({
      id: 'saver',
      kind: 'saver',
      label: `Video Hemat Kuota${resSuffix}`,
      sublabel: 'Tanpa watermark · File paling ringan',
      ext,
      sizeBytes: params.saverSize ?? null,
      watermarkFree: true,
      downloadPath,
      proxyDownloadPath,
      directDownload: mode === 'direct',
    });
  }

  if (params.audioUrl && isSafeHttpUrl(params.audioUrl)) {
    const ext = params.audioExt || 'mp3';
    const proxyDownloadPath =
      mode === 'direct'
        ? createSignedDownloadPath({
            url: params.audioUrl,
            title,
            platform: params.platform,
            ext,
            kind: 'audio',
            referer: params.referer,
          }) ?? undefined
        : undefined;
    const downloadPath =
      mode === 'direct'
        ? params.audioUrl
        : `/api/download/${registerMediaTarget({
            url: params.audioUrl,
            filename: sanitizeFilename(title, params.platform, ext),
            kind: 'audio',
            contentTypeHint: ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg',
            referer: params.referer,
          })}`;
    formats.push({
      id: 'audio',
      kind: 'audio',
      label: `Hanya Suara (${ext.toUpperCase()})`,
      sublabel: 'Cocok untuk lagu atau rekaman suara',
      ext,
      sizeBytes: params.audioSize ?? null,
      watermarkFree: true,
      downloadPath,
      proxyDownloadPath,
      directDownload: mode === 'direct',
    });
  }

  const videoCount = formats.filter((f) => f.kind !== 'audio').length;
  let note = params.note;
  if (!note && videoCount === 0 && formats.length > 0) {
    note =
      'Catatan: Sumber video ini hanya menyediakan file suara saja. Pastikan tautan mengarah ke video/Reels publik.';
  } else if (!note && videoCount === 1) {
    note =
      'Catatan: Pilihan resolusi mengikuti file yang disediakan langsung oleh aplikasi asalnya (saat ini tersedia 1 ukuran video).';
  }

  let thumbnailPath: string | null = null;
  if (params.thumbnailUrl && isSafeHttpUrl(params.thumbnailUrl)) {
    if (mode === 'direct') {
      thumbnailPath = params.thumbnailUrl;
    } else {
      const thumbToken = registerMediaTarget({
        url: params.thumbnailUrl,
        filename: 'cover.jpg',
        kind: 'image',
        contentTypeHint: 'image/jpeg',
        referer: params.referer,
      });
      thumbnailPath = `/api/thumb/${thumbToken}`;
    }
  }

  return {
    id: crypto.randomBytes(8).toString('hex'),
    platform: params.platform,
    sourceUrl: params.sourceUrl,
    title,
    author: params.author.trim() || 'Kreator',
    durationSec: params.durationSec,
    thumbnailPath,
    formats,
    note,
  };
}

async function tryCobaltApi(
  url: string,
  platform: PlatformId,
  mode: ExtractMode
): Promise<ExtractedVideoResult | null> {
  const endpoint = process.env.COBALT_API_URL?.trim();
  if (!endpoint || !isSafeHttpUrl(endpoint)) return null;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const apiKey = process.env.COBALT_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Api-Key ${apiKey}`;
  }

  try {
    const { response } = await safeFetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        url,
        videoQuality: '1080',
        filenameStyle: 'pretty',
        downloadMode: 'auto',
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      status?: string;
      url?: string;
      filename?: string;
      picker?: { type?: string; url?: string }[];
    };

    const mediaUrl =
      data.url ||
      data.picker?.find((item) => item.type === 'video' && item.url)?.url ||
      null;

    if (!mediaUrl || !isSafeHttpUrl(mediaUrl)) return null;

    const cleanTitle = data.filename?.replace(/\.(mp4|webm|mp3)$/i, '') || `Video ${platform}`;
    return buildResult({
      platform,
      sourceUrl: url,
      title: cleanTitle,
      author: platform === 'youtube' ? 'YouTube Shorts' : platform === 'instagram' ? 'Instagram' : platform === 'facebook' ? 'Facebook' : 'TikTok',
      durationSec: null,
      thumbnailUrl: null,
      hdUrl: mediaUrl,
      referer: url,
      mode,
    });
  } catch {
    return null;
  }
}

async function extractTikTok(
  url: string,
  mode: ExtractMode
): Promise<ExtractedVideoResult | null> {
  const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`;
  const { response } = await safeFetch(apiUrl, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    code?: number;
    data?: {
      title?: string;
      duration?: number;
      cover?: string;
      origin_cover?: string;
      hdplay?: string;
      play?: string;
      music?: string;
      size?: number;
      hd_size?: number;
      author?: { nickname?: string; unique_id?: string };
    };
  };

  if (payload.code !== 0 || !payload.data) return null;
  const d = payload.data;
  const hdUrl = d.hdplay || null;
  const sdUrl = d.play || null;
  const audioUrl = d.music || null;

  if (!hdUrl && !sdUrl && !audioUrl) return null;

  return buildResult({
    platform: 'tiktok',
    sourceUrl: url,
    title: d.title || 'Video TikTok',
    author: d.author?.nickname || (d.author?.unique_id ? `@${d.author.unique_id}` : 'TikTok'),
    durationSec: typeof d.duration === 'number' ? d.duration : null,
    thumbnailUrl: d.origin_cover || d.cover || null,
    hdUrl: hdUrl && hdUrl !== sdUrl ? hdUrl : sdUrl,
    hdSize: hdUrl && hdUrl !== sdUrl ? (d.hd_size ?? null) : (d.size ?? null),
    sdUrl: hdUrl && hdUrl !== sdUrl ? sdUrl : null,
    sdSize: hdUrl && hdUrl !== sdUrl ? (d.size ?? null) : null,
    audioUrl,
    referer: 'https://www.tiktok.com/',
    mode,
  });
}

async function extractOpenGraphMedia(
  url: string,
  platform: PlatformId,
  mode: ExtractMode
): Promise<ExtractedVideoResult | null> {
  const { response } = await safeFetch(url, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    },
  });

  if (!response.ok) return null;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    return null;
  }

  const html = (await response.text()).slice(0, 1_500_000);
  const title =
    readMetaContent(html, 'property', 'og:title') ||
    readMetaContent(html, 'name', 'twitter:title') ||
    `Video ${platform}`;
  const thumbnail =
    readMetaContent(html, 'property', 'og:image') ||
    readMetaContent(html, 'name', 'twitter:image') ||
    null;

  let hdUrl: string | null = null;
  let sdUrl: string | null = null;

  if (platform === 'facebook') {
    const hdMatch =
      html.match(/"browser_native_hd_url"\s*:\s*"([^"]+)"/) ||
      html.match(/"playable_url_quality_hd"\s*:\s*"([^"]+)"/) ||
      html.match(/"hd_src"\s*:\s*"([^"]+)"/);
    const sdMatch =
      html.match(/"browser_native_sd_url"\s*:\s*"([^"]+)"/) ||
      html.match(/"playable_url"\s*:\s*"([^"]+)"/) ||
      html.match(/"sd_src"\s*:\s*"([^"]+)"/);
    if (hdMatch) hdUrl = unescapeJsonUrl(hdMatch[1]);
    if (sdMatch) sdUrl = unescapeJsonUrl(sdMatch[1]);
  }

  if (platform === 'instagram') {
    const igVideoMatch = html.match(/"video_url"\s*:\s*"([^"]+)"/);
    if (igVideoMatch) {
      hdUrl = unescapeJsonUrl(igVideoMatch[1]);
    }
  }

  if (!hdUrl && !sdUrl) {
    const ogVideo =
      readMetaContent(html, 'property', 'og:video:secure_url') ||
      readMetaContent(html, 'property', 'og:video:url') ||
      readMetaContent(html, 'property', 'og:video');
    if (ogVideo && /\.(mp4|mov|webm)(\?|$)/i.test(ogVideo)) {
      hdUrl = ogVideo;
    }
  }

  if (!hdUrl && !sdUrl) return null;

  return buildResult({
    platform,
    sourceUrl: url,
    title: title.replace(/\s*\|\s*(Facebook|Instagram|YouTube).*$/i, ''),
    author: platform === 'facebook' ? 'Facebook' : platform === 'instagram' ? 'Instagram' : 'YouTube Shorts',
    durationSec: null,
    thumbnailUrl: thumbnail,
    hdUrl: hdUrl || sdUrl,
    sdUrl: hdUrl && sdUrl && hdUrl !== sdUrl ? sdUrl : null,
    referer: url,
    mode,
  });
}

export class ExtractionError extends Error {
  hint: string;
  statusCode: number;

  constructor(message: string, hint: string, statusCode = 422) {
    super(message);
    this.hint = hint;
    this.statusCode = statusCode;
  }
}

function cleanTrackingParams(rawUrl: string, platform: PlatformId): string {
  try {
    const parsed = new URL(rawUrl);
    const stripKeys = ['igsh', 'igshid', 'cnvx', 'utm_source', 'utm_medium', 'utm_campaign', 'fbclid', 'si'];
    for (const key of stripKeys) {
      parsed.searchParams.delete(key);
    }
    if (platform === 'instagram' && (parsed.pathname.includes('/reel/') || parsed.pathname.includes('/p/'))) {
      return `${parsed.origin}${parsed.pathname}`;
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

interface RapidApiAttempt {
  configured: boolean;
  result: ExtractedVideoResult | null;
  diagnostic?: string;
}

async function tryRapidApi(
  url: string,
  platform: PlatformId,
  mode: ExtractMode
): Promise<RapidApiAttempt> {
  const apiKey = process.env.RAPIDAPI_KEY?.trim();
  if (!apiKey) return { configured: false, result: null };

  const rawHost = process.env.RAPIDAPI_HOST?.trim() || 'social-download-all-in-one.p.rapidapi.com';
  const rawEndpoint =
    process.env.RAPIDAPI_ENDPOINT?.trim() || `https://${rawHost}/v1/social/autolink`;

  if (!isSafeHttpUrl(rawEndpoint)) {
    return {
      configured: true,
      result: null,
      diagnostic: 'Alamat RAPIDAPI_ENDPOINT tidak valid.',
    };
  }

  let endpointHost = rawHost;
  try {
    endpointHost = new URL(rawEndpoint).host;
  } catch {
    return {
      configured: true,
      result: null,
      diagnostic: 'Alamat RAPIDAPI_HOST tidak valid.',
    };
  }

  const cleanedUrl = cleanTrackingParams(url, platform);

  try {
    const { response } = await safeFetch(
      rawEndpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': endpointHost,
        },
        body: JSON.stringify({ url: cleanedUrl }),
      },
      4,
      mode === 'direct' ? 8800 : FETCH_TIMEOUT_MS
    );

    if (!response.ok) {
      let reason = `Layanan RapidAPI mengembalikan kode ${response.status}.`;
      if (response.status === 401 || response.status === 403) {
        reason = 'RAPIDAPI_KEY ditolak atau paket di RapidAPI belum aktif (401/403).';
      } else if (response.status === 404) {
        reason = 'Endpoint RapidAPI tidak ditemukan (404). Cek RAPIDAPI_HOST / RAPIDAPI_ENDPOINT.';
      } else if (response.status === 429) {
        reason = 'Kuota bulanan RapidAPI sedang penuh atau dibatasi sementara (429).';
      } else if (response.status >= 500) {
        reason = `Server RapidAPI sedang sibuk atau gangguan sementara (${response.status}).`;
      }
      return { configured: true, result: null, diagnostic: reason };
    }

    const payload: unknown = await response.json();
    const parsed = parseRapidApiPayload(payload);
    if (!parsed) {
      const apiMsg =
        payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).message === 'string'
          ? String((payload as Record<string, unknown>).message).slice(0, 120)
          : '';
      return {
        configured: true,
        result: null,
        diagnostic: apiMsg
          ? `RapidAPI belum berhasil membaca video ini (${apiMsg}).`
          : 'RapidAPI merespons, tetapi tautan video tidak ditemukan (mungkin privat atau format berubah).',
      };
    }

    const fallbackAuthor =
      platform === 'youtube'
        ? 'YouTube Shorts'
        : platform === 'instagram'
          ? 'Instagram'
          : platform === 'facebook'
            ? 'Facebook'
            : 'TikTok';

    return {
      configured: true,
      result: buildResult({
        platform,
        sourceUrl: url,
        title: parsed.title || `Video ${fallbackAuthor}`,
        author: parsed.author || fallbackAuthor,
        durationSec: parsed.durationSec,
        thumbnailUrl: parsed.thumbnailUrl,
        hdUrl: parsed.hd?.url ?? null,
        hdLabel: parsed.hd?.qualityLabel,
        hdExt: parsed.hd?.ext,
        hdSize: parsed.hd?.sizeBytes ?? null,
        sdUrl: parsed.sd?.url ?? null,
        sdLabel: parsed.sd?.qualityLabel,
        sdExt: parsed.sd?.ext,
        sdSize: parsed.sd?.sizeBytes ?? null,
        saverUrl: parsed.saver?.url ?? null,
        saverLabel: parsed.saver?.qualityLabel,
        saverExt: parsed.saver?.ext,
        saverSize: parsed.saver?.sizeBytes ?? null,
        audioUrl: parsed.audioUrl,
        audioExt: parsed.audioExt,
        audioSize: parsed.audioSizeBytes,
        note:
          !parsed.hd && !parsed.sd && !parsed.saver && parsed.rawMediaSummary
            ? `Info format dari API: ${parsed.rawMediaSummary}`
            : undefined,
        referer: url,
        mode,
      }),
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      configured: true,
      result: null,
      diagnostic: isTimeout
        ? 'Koneksi ke RapidAPI terlalu lama (timeout). Coba tekan Ambil Video sekali lagi.'
        : 'Gagal terhubung ke server RapidAPI. Coba beberapa saat lagi.',
    };
  }
}

export async function extractVideoInfo(
  url: string,
  platform: PlatformId,
  options: { mode?: ExtractMode } = {}
): Promise<ExtractedVideoResult> {
  const mode: ExtractMode = options.mode ?? 'proxy';

  // 1. Optional self-hosted Cobalt resolver
  const cobaltResult = await tryCobaltApi(url, platform, mode);
  if (cobaltResult) return cobaltResult;

  // 2. For TikTok, try unlimited free TikWM first to save RapidAPI monthly quota
  if (platform === 'tiktok') {
    try {
      const tikResult = await extractTikTok(url, mode);
      if (tikResult) return tikResult;
    } catch {
      // Fall through to RapidAPI fallback below
    }

    const rapidTik = await tryRapidApi(url, platform, mode);
    if (rapidTik.result) return rapidTik.result;

    throw new ExtractionError(
      'Video TikTok ini belum bisa diambil saat ini.',
      rapidTik.diagnostic ||
        'Pastikan akun pemilik video tidak dikunci (privat), lalu coba salin ulang link dari tombol Bagikan.'
    );
  }

  // 3. For IG / FB / YT Shorts, prefer RapidAPI (if configured) before scraping fallback
  const rapidAttempt = await tryRapidApi(url, platform, mode);
  if (rapidAttempt.result) {
    const hasVideo = rapidAttempt.result.formats.some((f) => f.kind !== 'audio');
    // Safety net: if RapidAPI only returned audio on IG/FB, try public HTML video fallback and merge
    if (!hasVideo && (platform === 'instagram' || platform === 'facebook')) {
      try {
        const ogResult = await extractOpenGraphMedia(
          cleanTrackingParams(url, platform),
          platform,
          mode
        );
        if (ogResult && ogResult.formats.some((f) => f.kind !== 'audio')) {
          return {
            ...ogResult,
            title: rapidAttempt.result.title || ogResult.title,
            author: rapidAttempt.result.author || ogResult.author,
            durationSec: rapidAttempt.result.durationSec ?? ogResult.durationSec,
            thumbnailPath: rapidAttempt.result.thumbnailPath || ogResult.thumbnailPath,
            formats: [...ogResult.formats, ...rapidAttempt.result.formats],
            note: undefined,
          };
        }
      } catch {
        // Keep audio-only result below
      }
    }
    return rapidAttempt.result;
  }

  // 4. Facebook / Instagram public metadata & stream extractor
  if (platform === 'facebook' || platform === 'instagram') {
    try {
      const ogResult = await extractOpenGraphMedia(cleanTrackingParams(url, platform), platform, mode);
      if (ogResult) return ogResult;
    } catch {
      // Fall through to helpful error below
    }
    const label = platform === 'facebook' ? 'Facebook' : 'Instagram';
    if (rapidAttempt.configured) {
      throw new ExtractionError(
        `Video ${label} ini belum berhasil diambil.`,
        rapidAttempt.diagnostic ||
          `Pastikan link ${label} bersifat publik dan tidak dibatasi login.`
      );
    }
    throw new ExtractionError(
      `Video ${label} ini sedang dilindungi atau membutuhkan akses masuk.`,
      `Pastikan video ${label} bersifat publik. Jika masih belum bisa, admin dapat menambahkan RAPIDAPI_KEY di pengaturan Environment variables Netlify agar semua platform bisa diambil.`
    );
  }

  // 5. YouTube Shorts requires RapidAPI or Cobalt resolver
  if (rapidAttempt.configured) {
    throw new ExtractionError(
      'Video YouTube Shorts belum berhasil diambil.',
      rapidAttempt.diagnostic ||
        'Coba salin ulang link YouTube Shorts publik lalu tekan Ambil Video kembali.'
    );
  }
  throw new ExtractionError(
    'YouTube Shorts membutuhkan kunci layanan pengambil video (RAPIDAPI_KEY atau COBALT_API_URL).',
    'Tambahkan RAPIDAPI_KEY di pengaturan Environment variables Netlify agar YouTube Shorts bisa langsung diunduh HD.'
  );
}
