import type { PlatformId } from './videoUrl.ts';

export interface HistoryItem {
  id: string;
  platform: PlatformId;
  title: string;
  author: string;
  sourceUrl: string;
  qualityLabel: string;
  formatExt: string;
  durationSec: number | null;
  downloadedAt: number;
}

export const HISTORY_STORAGE_KEY = 'simpan_video_history_v1';
export const LARGE_TEXT_STORAGE_KEY = 'simpan_video_large_text_v1';
export const MAX_HISTORY_ITEMS = 25;

export function addHistoryItem(list: HistoryItem[], next: HistoryItem): HistoryItem[] {
  const withoutDup = list.filter(
    (item) => !(item.sourceUrl === next.sourceUrl && item.qualityLabel === next.qualityLabel)
  );
  return [next, ...withoutDup].slice(0, MAX_HISTORY_ITEMS);
}

export function removeHistoryItem(list: HistoryItem[], id: string): HistoryItem[] {
  return list.filter((item) => item.id !== id);
}

export function filterHistory(
  list: HistoryItem[],
  platform: PlatformId | 'all'
): HistoryItem[] {
  if (platform === 'all') return list;
  return list.filter((item) => item.platform === platform);
}

export function parseStoredHistory(raw: string | null): HistoryItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validPlatforms = new Set<string>(['tiktok', 'instagram', 'facebook', 'youtube']);
    return parsed
      .filter((entry): entry is HistoryItem => {
        if (!entry || typeof entry !== 'object') return false;
        const e = entry as Record<string, unknown>;
        return (
          typeof e.id === 'string' &&
          typeof e.platform === 'string' &&
          validPlatforms.has(e.platform) &&
          typeof e.title === 'string' &&
          typeof e.author === 'string' &&
          typeof e.sourceUrl === 'string' &&
          typeof e.qualityLabel === 'string' &&
          typeof e.formatExt === 'string' &&
          typeof e.downloadedAt === 'number'
        );
      })
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function formatIndonesianDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}
