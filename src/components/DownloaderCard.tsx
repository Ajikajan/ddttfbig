import type { FormEvent } from 'react';
import {
  ClipboardPaste,
  X,
  ArrowDownToLine,
  Loader2,
  AlertCircle,
  Type,
  Check,
} from 'lucide-react';
import {
  PLATFORM_DETAILS,
  parseVideoUrl,
} from '../utils/videoUrl.ts';
import type { ExtractedVideoResult, VideoFormatOption } from '../types/video.ts';
import { VideoResultCard } from './VideoResultCard.tsx';

interface DownloaderCardProps {
  urlValue: string;
  onUrlChange: (val: string) => void;
  onSubmit: (rawUrl: string) => void;
  onClear: () => void;
  isLoading: boolean;
  error: { message: string; hint?: string } | null;
  clipboardMessage: string | null;
  onPasteFromClipboard: () => void;
  result: ExtractedVideoResult | null;
  downloadState: {
    formatId: string;
    status: 'downloading' | 'saved' | 'opened' | 'error';
    progress: number | null;
  } | null;
  onDownloadOption: (format: VideoFormatOption) => void;
  onResetResult: () => void;
  canShareToGallery?: boolean;
  onShareToGallery?: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export function DownloaderCard({
  urlValue,
  onUrlChange,
  onSubmit,
  onClear,
  isLoading,
  error,
  clipboardMessage,
  onPasteFromClipboard,
  result,
  downloadState,
  onDownloadOption,
  onResetResult,
  canShareToGallery,
  onShareToGallery,
  largeText,
  onToggleLargeText,
  inputRef,
}: DownloaderCardProps) {
  const detected = urlValue.trim() ? parseVideoUrl(urlValue) : null;

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(urlValue);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <label
          htmlFor="video-url-input"
          className="text-base font-bold text-slate-900"
        >
          Tempel Link Video
        </label>

        <button
          type="button"
          onClick={onToggleLargeText}
          aria-pressed={largeText}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
            largeText
              ? 'bg-[#0F766E] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
          }`}
        >
          <Type className="w-4 h-4" aria-hidden="true" />
          <span>{largeText ? 'Teks Besar Aktif' : 'Teks Besar'}</span>
        </button>
      </div>

      <form onSubmit={handleFormSubmit} noValidate>
        <div className="relative">
          <input
            ref={inputRef}
            id="video-url-input"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={urlValue}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="Tempel link TikTok, IG, FB, atau YT Shorts di sini..."
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'url-error-message' : 'url-helper-message'}
            className={`w-full min-h-[58px] pl-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-base text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-[#0F766E] focus:outline-2 focus:outline-[#0F766E]/25 transition-colors ${
              urlValue ? 'pr-12' : 'pr-4'
            }`}
          />
          {urlValue && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Hapus link"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div id="url-helper-message" className="min-h-[24px] mt-2 text-sm">
          {detected?.valid && detected.platform && (
            <p className="text-[#0F766E] font-medium inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Link {PLATFORM_DETAILS[detected.platform].name} terdeteksi · Siap diambil
              </span>
            </p>
          )}
          {!detected?.valid && clipboardMessage && (
            <p className="text-slate-600 font-medium">{clipboardMessage}</p>
          )}
          {!detected && !clipboardMessage && (
            <p className="text-slate-500">
              Mendukung link dari TikTok, Instagram, Facebook, dan YouTube Shorts.
            </p>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-3">
          <button
            type="button"
            onClick={onPasteFromClipboard}
            disabled={isLoading}
            className="min-h-[54px] px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 disabled:opacity-60 text-slate-900 text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
          >
            <ClipboardPaste className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Tempel Link</span>
          </button>

          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[54px] px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-75 active:scale-[0.99] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                <span>Sedang Mengambil Video...</span>
              </>
            ) : (
              <>
                <ArrowDownToLine className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Ambil Video</span>
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div
          id="url-error-message"
          role="alert"
          className="mt-5 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-base font-semibold text-red-900 leading-snug">
              {error.message}
            </p>
            {error.hint && (
              <p className="mt-1 text-sm text-red-800 leading-relaxed">{error.hint}</p>
            )}
          </div>
        </div>
      )}

      {result && !isLoading && (
        <VideoResultCard
          result={result}
          downloadState={downloadState}
          onDownloadOption={onDownloadOption}
          onReset={onResetResult}
          canShareToGallery={canShareToGallery}
          onShareToGallery={onShareToGallery}
        />
      )}
    </div>
  );
}
