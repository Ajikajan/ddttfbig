import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import dotenv from 'dotenv';
import { parseVideoUrl } from './src/utils/videoUrl.ts';
import {
  extractVideoInfo,
  ExtractionError,
  getMediaTarget,
  safeFetch,
} from './server/extractors.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

// Baseline security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Simple per-IP rate limiter for extraction requests (20 requests / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkExtractRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress) ||
    'unknown';

  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }

  if (bucket.count >= 20) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dalam waktu singkat.',
      hint: 'Mohon tunggu sekitar satu menit lalu coba kembali.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    rapidApiConfigured: Boolean(process.env.RAPIDAPI_KEY?.trim()),
    cobaltConfigured: Boolean(process.env.COBALT_API_URL?.trim()),
  });
});

app.post('/api/extract', checkExtractRateLimit, async (req: Request, res: Response) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
  const parsed = parseVideoUrl(rawUrl);

  if (!parsed.valid || !parsed.platform) {
    res.status(400).json({
      error: parsed.error || 'Link video tidak valid.',
      platform: parsed.platform,
    });
    return;
  }

  try {
    const result = await extractVideoInfo(parsed.normalizedUrl, parsed.platform);
    res.json(result);
  } catch (err) {
    if (err instanceof ExtractionError) {
      res.status(err.statusCode).json({
        error: err.message,
        hint: err.hint,
        platform: parsed.platform,
      });
      return;
    }

    res.status(502).json({
      error: 'Maaf, server sedang kesulitan membaca video tersebut.',
      hint: 'Pastikan koneksi lancar dan video tidak dikunci (privat), lalu coba beberapa saat lagi.',
      platform: parsed.platform,
    });
  }
});

app.get('/api/download/:token', async (req: Request, res: Response) => {
  const token = String(req.params.token || '');
  const target = getMediaTarget(token);
  if (!target || target.kind === 'image') {
    res.status(404).json({
      error: 'Tautan unduhan sudah kedaluwarsa.',
      hint: 'Silakan tekan tombol Ambil Video kembali untuk membuat link baru.',
    });
    return;
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (target.referer) {
      headers.Referer = target.referer;
    }

    const { response } = await safeFetch(target.url, { headers });
    if (!response.ok || !response.body) {
      res.status(502).json({
        error: 'Gagal mengunduh file dari sumber video.',
      });
      return;
    }

    const upstreamType = response.headers.get('content-type') || target.contentTypeHint;
    const safeContentType =
      upstreamType.startsWith('video/') ||
      upstreamType.startsWith('audio/') ||
      upstreamType === 'application/octet-stream'
        ? upstreamType
        : target.contentTypeHint;

    const safeFilename = target.filename.replace(/[\r\n"]/g, '');
    res.setHeader('Content-Type', safeContentType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Cache-Control', 'no-store');
    const contentLength = response.headers.get('content-length');
    if (contentLength && /^\d+$/.test(contentLength)) {
      res.setHeader('Content-Length', contentLength);
    }

    const nodeStream = Readable.fromWeb(response.body as unknown as NodeWebReadableStream);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Tidak dapat mengunduh file saat ini.' });
    }
  }
});

app.get('/api/thumb/:token', async (req: Request, res: Response) => {
  const token = String(req.params.token || '');
  const target = getMediaTarget(token);
  if (!target || target.kind !== 'image') {
    res.status(404).end();
    return;
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (target.referer) {
      headers.Referer = target.referer;
    }

    const { response } = await safeFetch(target.url, { headers });
    if (!response.ok || !response.body) {
      res.status(404).end();
      return;
    }

    const upstreamType = response.headers.get('content-type') || '';
    if (!upstreamType.startsWith('image/')) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', upstreamType);
    res.setHeader('Cache-Control', 'public, max-age=600');
    const nodeStream = Readable.fromWeb(response.body as unknown as NodeWebReadableStream);
    nodeStream.on('error', () => res.end());
    nodeStream.pipe(res);
  } catch {
    res.status(404).end();
  }
});

async function startServer(): Promise<void> {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Simpan Video server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
