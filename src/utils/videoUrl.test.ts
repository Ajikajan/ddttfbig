import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVideoUrl,
  extractFirstUrl,
  isBlockedIpOrLocalhost,
  formatDuration,
  formatBytes,
  sanitizeFilename,
  isSafeHttpUrl,
} from './videoUrl.ts';

test('extractFirstUrl pulls URL out of shared Indonesian chat text', () => {
  const shared = 'Pak lihat video lucu ini https://vt.tiktok.com/ZSN12345/ bagus banget!';
  assert.equal(extractFirstUrl(shared), 'https://vt.tiktok.com/ZSN12345/');
});

test('parseVideoUrl detects TikTok, Instagram, Facebook, and YouTube Shorts', () => {
  assert.deepEqual(parseVideoUrl('https://www.tiktok.com/@bapak/video/1234567890').platform, 'tiktok');
  assert.equal(parseVideoUrl('https://vt.tiktok.com/ZSN999/').platform, 'tiktok');
  assert.equal(parseVideoUrl('https://www.instagram.com/reel/C12345Abc/').platform, 'instagram');
  assert.equal(parseVideoUrl('https://fb.watch/abc123/').platform, 'facebook');
  assert.equal(parseVideoUrl('https://www.facebook.com/reel/987654321').platform, 'facebook');
  assert.equal(parseVideoUrl('https://youtube.com/shorts/dQw4w9WgXcQ').platform, 'youtube');
  assert.equal(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ').platform, 'youtube');
});

test('parseVideoUrl rejects empty, unsupported, non-http, and credentialed URLs', () => {
  assert.equal(parseVideoUrl('').valid, false);
  assert.equal(parseVideoUrl('   ').valid, false);
  assert.equal(parseVideoUrl('https://google.com/search?q=video').valid, false);
  assert.equal(parseVideoUrl('https://tiktok.com.evil.example/video/1').valid, false);
  assert.equal(parseVideoUrl('javascript:alert(1)').valid, false);
  assert.equal(parseVideoUrl('https://user:pass@www.tiktok.com/@a/video/1').valid, false);
});

test('parseVideoUrl auto-prefixes bare supported domain URLs', () => {
  const result = parseVideoUrl('vt.tiktok.com/ZSN888');
  assert.equal(result.valid, true);
  assert.equal(result.platform, 'tiktok');
  assert.equal(result.normalizedUrl, 'https://vt.tiktok.com/ZSN888');
});

test('isBlockedIpOrLocalhost blocks loopback, private, and link-local metadata hosts', () => {
  assert.equal(isBlockedIpOrLocalhost('localhost'), true);
  assert.equal(isBlockedIpOrLocalhost('127.0.0.1'), true);
  assert.equal(isBlockedIpOrLocalhost('169.254.169.254'), true);
  assert.equal(isBlockedIpOrLocalhost('10.0.0.5'), true);
  assert.equal(isBlockedIpOrLocalhost('172.16.0.1'), true);
  assert.equal(isBlockedIpOrLocalhost('192.168.1.10'), true);
  assert.equal(isBlockedIpOrLocalhost('[::1]'), true);
  assert.equal(isBlockedIpOrLocalhost('metadata.google.internal'), true);
  assert.equal(isBlockedIpOrLocalhost('www.tiktok.com'), false);
  assert.equal(isBlockedIpOrLocalhost('p16-sign-sg.tiktokcdn.com'), false);
});

test('isSafeHttpUrl enforces http/https and blocks local hosts', () => {
  assert.equal(isSafeHttpUrl('https://cdn.example.com/video.mp4'), true);
  assert.equal(isSafeHttpUrl('http://127.0.0.1:8080/secret'), false);
  assert.equal(isSafeHttpUrl('file:///etc/passwd'), false);
  assert.equal(isSafeHttpUrl('javascript:void(0)'), false);
});

test('formatDuration and formatBytes produce clean tabular-friendly text', () => {
  assert.equal(formatDuration(0), '');
  assert.equal(formatDuration(45), '0:45');
  assert.equal(formatDuration(125), '2:05');
  assert.equal(formatBytes(512 * 1024), '512 KB');
  assert.equal(formatBytes(4.5 * 1024 * 1024), '4.5 MB');
  assert.equal(formatBytes(null), '');
});

test('sanitizeFilename removes unsafe characters and normalizes extension', () => {
  assert.equal(
    sanitizeFilename('Resep Soto Ayam Enak! #masak/2026', 'tiktok', 'MP4'),
    'Resep-Soto-Ayam-Enak-masak2026.mp4'
  );
  assert.equal(sanitizeFilename('!!!', 'youtube', 'mp3'), 'simpan-video-youtube.mp3');
});
