import type { PlatformId } from '../utils/videoUrl.ts';

export type QualityKind = 'hd' | 'sd' | 'saver' | 'audio';

export interface VideoFormatOption {
  id: string;
  kind: QualityKind;
  label: string;
  sublabel: string;
  ext: string;
  sizeBytes: number | null;
  watermarkFree: boolean;
  downloadPath: string;
  proxyDownloadPath?: string;
  directDownload?: boolean;
}

export interface ExtractedVideoResult {
  id: string;
  platform: PlatformId;
  sourceUrl: string;
  title: string;
  author: string;
  durationSec: number | null;
  thumbnailPath: string | null;
  formats: VideoFormatOption[];
  note?: string;
}

export interface ExtractApiError {
  error: string;
  hint?: string;
  platform?: PlatformId | null;
}
