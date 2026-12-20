import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSignedDownloadPath,
  verifySignedDownloadParams,
} from './signedDownload.ts';

test('signed download path signs and verifies validly and rejects tampering or expiry', () => {
  process.env.DOWNLOAD_SIGNING_SECRET = 'test-signing-secret-12345';

  const path = createSignedDownloadPath({
    url: 'https://cdn.example.com/video-hd.mp4',
    title: 'Video Ceramah Bagus',
    platform: 'instagram',
    ext: 'mp4',
    kind: 'video',
  });

  assert.ok(path);
  const parsedUrl = new URL(`https://example.netlify.app${path}`);
  const data = parsedUrl.searchParams.get('data');
  const sig = parsedUrl.searchParams.get('sig');

  const verified = verifySignedDownloadParams(data, sig);
  assert.ok(verified);
  assert.equal(verified.url, 'https://cdn.example.com/video-hd.mp4');
  assert.equal(verified.filename, 'Video-Ceramah-Bagus.mp4');
  assert.equal(verified.kind, 'video');

  // Tampered signature rejected
  assert.equal(verifySignedDownloadParams(data, `${sig}x`), null);

  // Expired token rejected
  const expiredPath = createSignedDownloadPath({
    url: 'https://cdn.example.com/video-hd.mp4',
    title: 'Old',
    platform: 'instagram',
    ext: 'mp4',
    kind: 'video',
    ttlMs: -1000,
  });
  assert.ok(expiredPath);
  const expiredUrl = new URL(`https://example.netlify.app${expiredPath}`);
  assert.equal(
    verifySignedDownloadParams(
      expiredUrl.searchParams.get('data'),
      expiredUrl.searchParams.get('sig')
    ),
    null
  );

  // Unsafe target URL refused
  assert.equal(
    createSignedDownloadPath({
      url: 'http://127.0.0.1/internal.mp4',
      title: 'Bad',
      platform: 'tiktok',
      ext: 'mp4',
      kind: 'video',
    }),
    null
  );

  delete process.env.DOWNLOAD_SIGNING_SECRET;
});
