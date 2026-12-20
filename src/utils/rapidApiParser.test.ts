import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRapidApiPayload, parseDurationValue } from './rapidApiParser.ts';

test('parseDurationValue parses numeric seconds and clock strings', () => {
  assert.equal(parseDurationValue(42), 42);
  assert.equal(parseDurationValue('01:25'), 85);
  assert.equal(parseDurationValue('01:02:03'), 3723);
  assert.equal(parseDurationValue(''), null);
  assert.equal(parseDurationValue(0), null);
});

test('parseRapidApiPayload extracts HD no-watermark, SD, and audio from medias[] format', () => {
  const result = parseRapidApiPayload({
    source: 'instagram',
    author: 'Masak Harian',
    title: 'Tips Goreng Kerupuk Mekar',
    thumbnail: 'https://cdn.example.com/thumb.jpg',
    duration: '00:55',
    medias: [
      { url: 'https://cdn.example.com/wm.mp4', quality: 'watermark', extension: 'mp4', type: 'video' },
      { url: 'https://cdn.example.com/sd.mp4', quality: 'sd', extension: 'mp4', type: 'video' },
      { url: 'https://cdn.example.com/hd.mp4', quality: 'hd_no_watermark', extension: 'mp4', type: 'video' },
      { url: 'https://cdn.example.com/audio.mp3', quality: 'audio', extension: 'mp3', type: 'audio' },
    ],
  });

  assert.ok(result);
  assert.equal(result.title, 'Tips Goreng Kerupuk Mekar');
  assert.equal(result.author, 'Masak Harian');
  assert.equal(result.durationSec, 55);
  assert.equal(result.hdUrl, 'https://cdn.example.com/hd.mp4');
  assert.equal(result.sdUrl, 'https://cdn.example.com/sd.mp4');
  assert.equal(result.audioUrl, 'https://cdn.example.com/audio.mp3');
  assert.equal(result.thumbnailUrl, 'https://cdn.example.com/thumb.jpg');
});

test('parseRapidApiPayload handles download_url flat format and rejects unsafe URLs', () => {
  const flat = parseRapidApiPayload({
    ok: true,
    title: 'Video Facebook Publik',
    duration: 34,
    download_url: 'https://cdn.example.com/fb.mp4',
    music_url: 'https://cdn.example.com/fb.mp3',
  });
  assert.ok(flat);
  assert.equal(flat.hdUrl, 'https://cdn.example.com/fb.mp4');
  assert.equal(flat.audioUrl, 'https://cdn.example.com/fb.mp3');

  const blocked = parseRapidApiPayload({
    ok: true,
    download_url: 'http://127.0.0.1/secret.mp4',
  });
  assert.equal(blocked, null);

  const failed = parseRapidApiPayload({
    ok: false,
    message: 'private post',
  });
  assert.equal(failed, null);
});

test('parseRapidApiPayload unwraps nested data envelope from Instagram Reels response', () => {
  const nested = parseRapidApiPayload({
    status: 'success',
    code: 200,
    data: {
      type: 'reel',
      title: 'Resep Sambal Bajak Rumahan',
      duration: 30.5,
      thumbnail: 'https://cdn.example.com/ig-thumb.jpg',
      author: { username: 'dapur_rumah', full_name: 'Dapur Rumah' },
      medias: [
        {
          url: 'https://cdn.example.com/ig-reel-720.mp4',
          quality: '720p',
          extension: 'mp4',
          video_available: true,
          audio_available: true,
        },
        {
          url: 'https://cdn.example.com/ig-reel-audio.mp3',
          quality: 'audio',
          extension: 'mp3',
          video_available: false,
          audio_available: true,
        },
      ],
    },
  });

  assert.ok(nested);
  assert.equal(nested.title, 'Resep Sambal Bajak Rumahan');
  assert.equal(nested.author, 'Dapur Rumah');
  assert.equal(nested.durationSec, 30.5);
  assert.equal(nested.hdUrl, 'https://cdn.example.com/ig-reel-720.mp4');
  assert.equal(nested.audioUrl, 'https://cdn.example.com/ig-reel-audio.mp3');
});

test('parseRapidApiPayload keeps mp4 video even when video_available is false', () => {
  const res = parseRapidApiPayload({
    data: {
      title: 'Reels Keluarga',
      medias: [
        {
          url: 'https://cdn.example.com/reel.mp4',
          extension: 'mp4',
          quality: 'HD',
          type: 'video',
          video_available: false,
        },
        {
          url: 'https://cdn.example.com/reel.mp3',
          extension: 'mp3',
          quality: 'audio',
          type: 'audio',
        },
      ],
    },
  });

  assert.ok(res);
  assert.equal(res.hdUrl, 'https://cdn.example.com/reel.mp4');
  assert.equal(res.audioUrl, 'https://cdn.example.com/reel.mp3');
});

test('parseRapidApiPayload maps 3+ video resolutions into HD, Standar, and Hemat Kuota plus audio', () => {
  const res = parseRapidApiPayload({
    title: 'Ceramah Singkat',
    medias: [
      { url: 'https://cdn.example.com/360.mp4', quality: '360p', extension: 'mp4', type: 'video', audio_available: true },
      { url: 'https://cdn.example.com/1080.mp4', quality: '1080p', extension: 'mp4', type: 'video', audio_available: true },
      { url: 'https://cdn.example.com/720.mp4', quality: '720p', extension: 'mp4', type: 'video', audio_available: true },
      { url: 'https://cdn.example.com/suara.mp3', quality: 'audio', extension: 'mp3', type: 'audio' },
    ],
  });

  assert.ok(res);
  assert.equal(res.hdUrl, 'https://cdn.example.com/1080.mp4');
  assert.equal(res.sdUrl, 'https://cdn.example.com/720.mp4');
  assert.equal(res.saverUrl, 'https://cdn.example.com/360.mp4');
  assert.equal(res.audioUrl, 'https://cdn.example.com/suara.mp3');
});

test('parseRapidApiPayload keeps mp4 video even when is_audio is true', () => {
  const res = parseRapidApiPayload({
    title: 'Kaget gk tuh',
    medias: [
      {
        url: 'https://cdn.example.com/reel-video.mp4',
        extension: 'mp4',
        type: 'video',
        quality: '720p',
        is_audio: true,
      },
    ],
  });

  assert.ok(res);
  assert.equal(res.hdUrl, 'https://cdn.example.com/reel-video.mp4');
  assert.equal(res.audioUrl, null);
});
