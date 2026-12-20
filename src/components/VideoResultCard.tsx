import { useState } from 'react';
import { Download, Film, Music, CheckCircle2, RotateCcw } from 'lucide-react';
import type { ExtractedVideoResult, VideoFormatOption } from '../types/video.ts';
import {
  PLATFORM_DETAILS,
  formatBytes,
  formatDuration,
} from '../utils/videoUrl.ts';

interface VideoResultCardProps {
  result: ExtractedVideoResult;
  onDownloadOption: (format: VideoFormatOption) => void;
  onReset: () => void;
}

export function VideoResultCard({
  result,
  onDownloadOption,
  onReset,
}: VideoResultCardProps) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const [startedFormatId, setStartedFormatId] = useState<string | null>(null);

  const platformName = PLATFORM_DETAILS[result.platform].name;
  const durationText = formatDuration(result.durationSec);

  const handleTrigger = (format: VideoFormatOption) => {
    setStartedFormatId(format.id);
    onDownloadOption(format);
  };

  return (
    <div
      data-testid="video-result-card"
      className="mt-6 pt-6 border-t border-slate-200"
    >
      <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
        <div className="w-full sm:w-36 aspect-video sm:aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 shrink-0 relative">
          {result.thumbnailPath && !thumbFailed ? (
            <img
              src={result.thumbnailPath}
              alt={`Cuplikan video ${result.title}`}
              referrerPolicy="no-referrer"
              onError={() => setThumbFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#CCFBF1] via-slate-100 to-slate-200 flex flex-col items-center justify-center text-slate-600 p-3 text-center">
              <Film className="w-7 h-7 text-[#0F766E] mb-1" aria-hidden="true" />
              <span className="text-xs font-medium">{platformName}</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-[#0F766E]">
            <span>{platformName}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>Tanpa Watermark</span>
            {durationText && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="tabular-nums text-slate-600">{durationText}</span>
              </>
            )}
          </div>

          <h3 className="mt-1.5 text-lg font-bold text-slate-900 leading-snug line-clamp-2">
            {result.title}
          </h3>
          <p className="mt-1 text-sm text-slate-600 truncate">{result.author}</p>
        </div>
      </div>

      <div className="mt-5 space-y-2.5">
        <p className="text-sm font-semibold text-slate-800">
          Pilih kualitas lalu tekan untuk menyimpan ke galeri:
        </p>

        {result.formats.map((format) => {
          const isPrimary = format.kind === 'hd';
          const isStarted = startedFormatId === format.id;
          const sizeLabel = formatBytes(format.sizeBytes);
          const Icon = format.kind === 'audio' ? Music : Download;

          return (
            <button
              key={format.id}
              type="button"
              onClick={() => handleTrigger(format)}
              className={`w-full min-h-[56px] px-4 py-3 rounded-xl flex items-center justify-between gap-4 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                isPrimary
                  ? 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    isPrimary ? 'bg-white/15 text-white' : 'bg-white text-[#0F766E]'
                  }`}
                >
                  {isStarted ? (
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-base font-bold leading-tight truncate">
                    {isStarted ? `Mengunduh ${format.label}...` : format.label}
                  </div>
                  <div
                    className={`text-sm mt-0.5 truncate ${
                      isPrimary ? 'text-teal-50' : 'text-slate-600'
                    }`}
                  >
                    {format.sublabel}
                    {sizeLabel ? ` · ${sizeLabel}` : ''}
                  </div>
                </div>
              </div>

              <span
                className={`text-sm font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                  isPrimary ? 'text-white' : 'text-[#0F766E]'
                }`}
              >
                {format.ext.toUpperCase()}
              </span>
            </button>
          );
        })}
      </div>

      {startedFormatId && (
        <p
          role="status"
          className="mt-3 text-sm font-medium text-[#0F766E] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {result.formats.find((f) => f.id === startedFormatId)?.directDownload
              ? 'Video dibuka untuk disimpan. Jika terputar di tab baru, tekan titik tiga (⋮) lalu pilih Download / Simpan.'
              : 'Unduhan dimulai. Cek folder Unduhan atau Galeri di HP Bapak.'}
          </span>
        </p>
      )}

      <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
        <button
          type="button"
          onClick={onReset}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Unduh Video Lain
        </button>
      </div>
    </div>
  );
}
