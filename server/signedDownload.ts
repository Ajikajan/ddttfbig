import crypto from 'node:crypto';
import { isSafeHttpUrl, sanitizeFilename } from '../src/utils/videoUrl.ts';
import type { PlatformId } from '../src/utils/videoUrl.ts';

export interface SignedDownloadPayload {
  url: string;
  filename: string;
  kind: 'video' | 'audio';
  referer?: string;
  exp: number;
}

const DEFAULT_TTL_MS = 30 * 60 * 1000;

export function getSigningSecret(): string | null {
  const secret =
    process.env.DOWNLOAD_SIGNING_SECRET?.trim() ||
    process.env.RAPIDAPI_KEY?.trim() ||
    process.env.COBALT_API_KEY?.trim() ||
    '';
  return secret.length >= 8 ? secret : null;
}

function computeHmac(dataB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(dataB64).digest('base64url');
}

export function createSignedDownloadPath(params: {
  url: string;
  title: string;
  platform: PlatformId;
  ext: string;
  kind: 'video' | 'audio';
  referer?: string;
  ttlMs?: number;
}): string | null {
  const secret = getSigningSecret();
  if (!secret || !isSafeHttpUrl(params.url)) return null;

  const payload: SignedDownloadPayload = {
    url: params.url,
    filename: sanitizeFilename(params.title, params.platform, params.ext),
    kind: params.kind,
    referer: params.referer && isSafeHttpUrl(params.referer) ? params.referer : undefined,
    exp: Date.now() + (params.ttlMs ?? DEFAULT_TTL_MS),
  };

  const dataB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = computeHmac(dataB64, secret);
  return `/api/download?data=${encodeURIComponent(dataB64)}&sig=${encodeURIComponent(sig)}`;
}

export function verifySignedDownloadParams(
  dataB64: string | null,
  sig: string | null
): SignedDownloadPayload | null {
  const secret = getSigningSecret();
  if (!secret || !dataB64 || !sig) return null;
  if (dataB64.length > 4096 || sig.length > 128) return null;

  const expected = computeHmac(dataB64, secret);
  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(dataB64, 'base64url').toString('utf8')
    ) as Partial<SignedDownloadPayload>;

    if (
      typeof parsed.url !== 'string' ||
      !isSafeHttpUrl(parsed.url) ||
      typeof parsed.filename !== 'string' ||
      (parsed.kind !== 'video' && parsed.kind !== 'audio') ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }

    const safeName = parsed.filename.replace(/[\r\n"\\/]/g, '').slice(0, 100) || 'simpan-video.mp4';
    return {
      url: parsed.url,
      filename: safeName,
      kind: parsed.kind,
      referer: parsed.referer && isSafeHttpUrl(parsed.referer) ? parsed.referer : undefined,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
