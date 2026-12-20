import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addHistoryItem,
  removeHistoryItem,
  filterHistory,
  parseStoredHistory,
  MAX_HISTORY_ITEMS,
} from './history.ts';
import type { HistoryItem } from './history.ts';

function makeItem(id: string, platform: HistoryItem['platform'], overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    id,
    platform,
    title: `Video ${id}`,
    author: '@bapak',
    sourceUrl: `https://www.tiktok.com/@bapak/video/${id}`,
    qualityLabel: 'HD Tanpa Watermark',
    formatExt: 'mp4',
    durationSec: 32,
    downloadedAt: 1700000000000,
    ...overrides,
  };
}

test('addHistoryItem deduplicates same URL+quality and keeps newest first', () => {
  const first = makeItem('1', 'tiktok');
  const second = makeItem('2', 'instagram', { sourceUrl: 'https://www.instagram.com/reel/abc' });
  const duplicateFirst = makeItem('1-new', 'tiktok', {
    sourceUrl: first.sourceUrl,
    qualityLabel: first.qualityLabel,
    downloadedAt: 1700000005000,
  });

  const result = addHistoryItem([second, first], duplicateFirst);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, '1-new');
  assert.equal(result[1].id, '2');
});

test('addHistoryItem enforces maximum history size', () => {
  let list: HistoryItem[] = [];
  for (let i = 0; i < MAX_HISTORY_ITEMS + 5; i++) {
    list = addHistoryItem(list, makeItem(String(i), 'facebook'));
  }
  assert.equal(list.length, MAX_HISTORY_ITEMS);
  assert.equal(list[0].id, String(MAX_HISTORY_ITEMS + 4));
});

test('removeHistoryItem and filterHistory behave predictably', () => {
  const list = [makeItem('1', 'tiktok'), makeItem('2', 'youtube'), makeItem('3', 'tiktok')];
  assert.equal(filterHistory(list, 'all').length, 3);
  assert.equal(filterHistory(list, 'tiktok').length, 2);
  assert.equal(filterHistory(list, 'instagram').length, 0);

  const removed = removeHistoryItem(list, '2');
  assert.equal(removed.length, 2);
  assert.equal(removed.some((item) => item.id === '2'), false);
});

test('parseStoredHistory handles malformed JSON and strips invalid entries', () => {
  assert.deepEqual(parseStoredHistory(null), []);
  assert.deepEqual(parseStoredHistory('{bad json'), []);
  const valid = makeItem('1', 'youtube');
  const raw = JSON.stringify([valid, { id: 'bad', platform: 'unknown' }]);
  const parsed = parseStoredHistory(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, '1');
});
