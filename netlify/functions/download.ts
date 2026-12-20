import { verifySignedDownloadParams } from '../../server/signedDownload.ts';
import { safeFetch } from '../../server/extractors.ts';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Metode tidak diizinkan.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const reqUrl = new URL(req.url);
  const dataB64 = reqUrl.searchParams.get('data');
  const sig = reqUrl.searchParams.get('sig');
  const verified = verifySignedDownloadParams(dataB64, sig);

  if (!verified) {
    return new Response(
      JSON.stringify({
        error: 'Tautan unduhan tidak valid atau sudah kedaluwarsa.',
        hint: 'Tekan tombol Ambil Video kembali untuk membuat link baru.',
      }),
      {
        status: 403,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent': BROWSER_UA,
      Accept: '*/*',
    };
    if (verified.referer) {
      headers.Referer = verified.referer;
    }

    const { response } = await safeFetch(verified.url, { headers }, 4, 20_000);
    if (!response.ok || !response.body) {
      return new Response(
        JSON.stringify({ error: 'Gagal mengambil file dari sumber video.' }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }

    const defaultType = verified.kind === 'audio' ? 'audio/mpeg' : 'video/mp4';
    const rawType = (response.headers.get('content-type') || defaultType).split(';')[0].trim().toLowerCase();
    const isAllowedMedia =
      rawType.startsWith('video/') ||
      rawType.startsWith('audio/') ||
      rawType === 'application/octet-stream';

    if (!isAllowedMedia) {
      return new Response(
        JSON.stringify({ error: 'Sumber video tidak mengirimkan file media yang valid.' }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }

    const safeContentType = rawType === 'application/octet-stream' ? defaultType : rawType;

    const outHeaders = new Headers({
      'Content-Type': safeContentType,
      'Content-Disposition': `attachment; filename="${verified.filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });

    const contentLength = response.headers.get('content-length');
    if (contentLength && /^\d+$/.test(contentLength)) {
      outHeaders.set('Content-Length', contentLength);
    }

    // Stream upstream video/audio straight back with attachment header so mobile saves directly to Downloads/Gallery
    return new Response(response.body, {
      status: 200,
      headers: outHeaders,
    });
  } catch {
    return new Response(
      JSON.stringify({ error: 'Tidak dapat mengunduh file saat ini.' }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}
