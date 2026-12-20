import { parseVideoUrl } from '../../src/utils/videoUrl.ts';
import { extractVideoInfo, ExtractionError } from '../../server/extractors.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  }

  let rawUrl = '';
  try {
    const rawBody = await req.text();
    if (rawBody.length > 32_768) {
      return jsonResponse({ error: 'Permintaan terlalu besar.' }, 413);
    }
    const payload = JSON.parse(rawBody) as { url?: unknown };
    rawUrl = typeof payload?.url === 'string' ? payload.url : '';
  } catch {
    return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);
  }

  const parsed = parseVideoUrl(rawUrl);
  if (!parsed.valid || !parsed.platform) {
    return jsonResponse(
      {
        error: parsed.error || 'Link video tidak valid.',
        platform: parsed.platform,
      },
      400
    );
  }

  try {
    // Use direct CDN mode on Netlify so large HD videos bypass the 6 MB serverless response limit
    const result = await extractVideoInfo(parsed.normalizedUrl, parsed.platform, {
      mode: 'direct',
    });
    return jsonResponse(result, 200);
  } catch (err) {
    if (err instanceof ExtractionError) {
      return jsonResponse(
        {
          error: err.message,
          hint: err.hint,
          platform: parsed.platform,
        },
        err.statusCode
      );
    }

    return jsonResponse(
      {
        error: 'Maaf, server sedang kesulitan membaca video tersebut.',
        hint: 'Pastikan koneksi lancar dan video tidak dikunci (privat), lalu coba beberapa saat lagi.',
        platform: parsed.platform,
      },
      502
    );
  }
}
