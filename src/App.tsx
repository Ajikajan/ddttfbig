import { useEffect, useRef, useState } from 'react';
import { Header } from './components/Header.tsx';
import { DownloaderCard } from './components/DownloaderCard.tsx';
import { PlatformGuide } from './components/PlatformGuide.tsx';
import { HistorySection } from './components/HistorySection.tsx';
import { HelpSection } from './components/HelpSection.tsx';
import type { ExtractedVideoResult, VideoFormatOption } from './types/video.ts';
import {
  extractFirstUrl,
  isSafeHttpUrl,
  parseVideoUrl,
  sanitizeFilename,
} from './utils/videoUrl.ts';
import {
  HISTORY_STORAGE_KEY,
  LARGE_TEXT_STORAGE_KEY,
  addHistoryItem,
  parseStoredHistory,
  removeHistoryItem,
} from './utils/history.ts';
import type { HistoryItem } from './utils/history.ts';

const HERO_IMAGE = '/src/assets/images/hero_dad_phone_1797756635311.jpg';
const GUIDE_IMAGE = '/src/assets/images/guide_download_visual_1797756631850.jpg';

export default function App() {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [urlValue, setUrlValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [clipboardMessage, setClipboardMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractedVideoResult | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      return parseStoredHistory(localStorage.getItem(HISTORY_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('text-large', largeText);
    try {
      localStorage.setItem(LARGE_TEXT_STORAGE_KEY, largeText ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [largeText]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [history]);

  const handleJumpToDownloader = () => {
    const target = document.getElementById('unduh');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      inputRef.current?.focus();
    }, 200);
  };

  const handleUrlChange = (value: string) => {
    setUrlValue(value);
    setError(null);
    setClipboardMessage(null);
  };

  const handleClear = () => {
    setUrlValue('');
    setError(null);
    setClipboardMessage(null);
    inputRef.current?.focus();
  };

  const handlePasteFromClipboard = async () => {
    setError(null);
    setClipboardMessage(null);
    if (!navigator.clipboard?.readText) {
      setClipboardMessage('Tekan lama pada kotak di atas lalu pilih Tempel.');
      inputRef.current?.focus();
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractFirstUrl(text);
      if (!extracted) {
        setClipboardMessage('Belum ada link yang tersalin. Salin dulu dari TikTok, IG, FB, atau YT.');
        return;
      }
      setUrlValue(extracted);
      setClipboardMessage('Link berhasil ditempel. Silakan tekan Ambil Video.');
    } catch {
      setClipboardMessage('Browser membatasi tempel otomatis. Tekan lama kotak lalu pilih Tempel.');
      inputRef.current?.focus();
    }
  };

  const handleExtract = async (rawInput: string) => {
    setClipboardMessage(null);
    const parsed = parseVideoUrl(rawInput);

    if (!parsed.valid || !parsed.platform) {
      setResult(null);
      setError({
        message: parsed.error || 'Link video tidak valid.',
        hint: 'Contoh yang benar: link video dari tombol Bagikan → Salin Tautan di TikTok, Instagram, Facebook, atau YouTube Shorts.',
      });
      return;
    }

    setUrlValue(parsed.normalizedUrl);
    setError(null);
    setResult(null);
    setDownloadState(null);
    setSavedFile(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.normalizedUrl }),
      });

      const payload = (await response.json().catch(() => null)) as
        | (ExtractedVideoResult & { error?: string; hint?: string })
        | null;

      if (!response.ok || !payload || !Array.isArray(payload.formats) || payload.formats.length === 0) {
        setError({
          message: payload?.error || 'Maaf, video ini belum bisa diambil saat ini.',
          hint:
            payload?.hint ||
            'Pastikan video tidak dikunci (privat), lalu coba salin ulang link dari aplikasinya.',
        });
        return;
      }

      setResult(payload);
    } catch {
      setError({
        message: 'Koneksi ke server sedang terganggu.',
        hint: 'Periksa jaringan internet Bapak lalu tekan tombol Ambil Video sekali lagi.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const [downloadState, setDownloadState] = useState<{
    formatId: string;
    status: 'downloading' | 'saved' | 'opened' | 'error';
    progress: number | null;
  } | null>(null);
  const [savedFile, setSavedFile] = useState<{ formatId: string; file: File } | null>(null);

  const canShareToGallery = (() => {
    if (!savedFile || downloadState?.status !== 'saved') return false;
    if (savedFile.formatId !== downloadState.formatId) return false;
    try {
      return typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({ files: [savedFile.file] }));
    } catch {
      return false;
    }
  })();

  const handleShareToGallery = async () => {
    if (!savedFile || !navigator.share) return;
    try {
      await navigator.share({
        files: [savedFile.file],
        title: result?.title || 'Simpan Video',
      });
    } catch {
      // User dismissed share sheet or browser cancelled
    }
  };

  const triggerAnchorDownload = (
    href: string,
    filename: string,
    openInNewTab = false
  ) => {
    const anchor = document.createElement('a');
    anchor.href = href;
    if (!openInNewTab) {
      anchor.download = filename;
    } else {
      anchor.target = '_blank';
    }
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleDownloadOption = async (format: VideoFormatOption) => {
    if (!result) return;
    const isExpressProxy = format.downloadPath.startsWith('/api/download/');
    const signedProxyPath =
      format.proxyDownloadPath && format.proxyDownloadPath.startsWith('/api/download?')
        ? format.proxyDownloadPath
        : null;
    const isDirectAllowed = Boolean(format.directDownload) && isSafeHttpUrl(format.downloadPath);
    if (!isExpressProxy && !signedProxyPath && !isDirectAllowed) return;

    const filename = sanitizeFilename(
      `${result.title}-${format.kind}`,
      result.platform,
      format.ext
    );

    const recordHistory = () => {
      const entry: HistoryItem = {
        id: `${result.id}-${format.id}-${Date.now()}`,
        platform: result.platform,
        title: result.title,
        author: result.author,
        sourceUrl: result.sourceUrl,
        qualityLabel: format.label,
        formatExt: format.ext,
        durationSec: result.durationSec,
        downloadedAt: Date.now(),
      };
      setHistory((prev) => addHistoryItem(prev, entry));
    };

    // Express server proxy already returns Content-Disposition: attachment
    if (isExpressProxy) {
      setSavedFile(null);
      triggerAnchorDownload(format.downloadPath, filename, false);
      setDownloadState({ formatId: format.id, status: 'saved', progress: 100 });
      recordHistory();
      return;
    }

    // Netlify direct mode: prefer same-origin HMAC-signed streaming proxy first (zero CORS), then direct CDN fetch
    const candidates: string[] = [];
    if (signedProxyPath) candidates.push(signedProxyPath);
    if (isDirectAllowed) candidates.push(format.downloadPath);

    setSavedFile(null);
    setDownloadState({ formatId: format.id, status: 'downloading', progress: 0 });
    const defaultMime = format.kind === 'audio' ? 'audio/mpeg' : 'video/mp4';

    for (const candidateUrl of candidates) {
      try {
        const isSameOriginProxy = candidateUrl.startsWith('/api/download?');
        const response = await fetch(
          candidateUrl,
          isSameOriginProxy ? undefined : { referrerPolicy: 'no-referrer' }
        );
        if (!response.ok) continue;

        const rawContentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (rawContentType.startsWith('text/') || rawContentType.includes('json')) {
          continue;
        }

        const contentLengthHeader = response.headers.get('content-length');
        const totalBytes =
          contentLengthHeader && /^\d+$/.test(contentLengthHeader)
            ? Number(contentLengthHeader)
            : format.sizeBytes && format.sizeBytes > 0
              ? format.sizeBytes
              : 0;

        const mimeType =
          rawContentType.startsWith('video/') || rawContentType.startsWith('audio/')
            ? rawContentType
            : defaultMime;

        let blob: Blob;
        if (response.body) {
          const reader = response.body.getReader();
          const chunks: BlobPart[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (totalBytes > 0) {
                const pct = Math.min(99, Math.round((received / totalBytes) * 100));
                setDownloadState({ formatId: format.id, status: 'downloading', progress: pct });
              }
            }
          }
          blob = new Blob(chunks, { type: mimeType });
        } else {
          const rawBlob = await response.blob();
          blob = new Blob([rawBlob], { type: mimeType });
        }

        if (blob.size === 0) continue;

        const blobUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(blobUrl, filename, false);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

        try {
          const file = new File([blob], filename, { type: mimeType });
          setSavedFile({ formatId: format.id, file });
        } catch {
          setSavedFile(null);
        }

        setDownloadState({ formatId: format.id, status: 'saved', progress: 100 });
        recordHistory();
        return;
      } catch {
        // Try next candidate URL
      }
    }

    // Fallback if both proxy streaming and direct CDN fetch failed (e.g., gigantic file + strict CORS)
    const fallbackUrl = isDirectAllowed ? format.downloadPath : signedProxyPath!;
    triggerAnchorDownload(fallbackUrl, filename, true);
    setDownloadState({ formatId: format.id, status: 'opened', progress: null });
    recordHistory();
  };

  const handleReuseLink = (sourceUrl: string) => {
    setUrlValue(sourceUrl);
    setError(null);
    setClipboardMessage('Link dimasukkan kembali. Tekan Ambil Video untuk mengunduh ulang.');
    handleJumpToDownloader();
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => removeHistoryItem(prev, id));
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col">
      <Header onJumpToDownloader={handleJumpToDownloader} />

      <main className="flex-1">
        <section
          id="unduh"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:pt-12 lg:pb-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-slate-600">
                TikTok · Instagram · Facebook · YouTube Shorts
              </p>
              <h1 className="mt-2.5 text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-slate-900 tracking-tight leading-[1.12]">
                Simpan Video Favorit Tanpa Watermark
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Cukup salin link lalu tempel di bawah. Tampilan bersih, huruf jelas, dan siap disimpan dalam kualitas HD.
              </p>

              <div className="mt-6">
                <DownloaderCard
                  urlValue={urlValue}
                  onUrlChange={handleUrlChange}
                  onSubmit={handleExtract}
                  onClear={handleClear}
                  isLoading={isLoading}
                  error={error}
                  clipboardMessage={clipboardMessage}
                  onPasteFromClipboard={handlePasteFromClipboard}
                  result={result}
                  downloadState={downloadState}
                  onDownloadOption={handleDownloadOption}
                  onResetResult={() => {
                    setResult(null);
                    setDownloadState(null);
                    setSavedFile(null);
                    setUrlValue('');
                    setError(null);
                    inputRef.current?.focus();
                  }}
                  canShareToGallery={canShareToGallery}
                  onShareToGallery={handleShareToGallery}
                  largeText={largeText}
                  onToggleLargeText={() => setLargeText((prev) => !prev)}
                  inputRef={inputRef}
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                <span>Tanpa daftar akun</span>
                <span aria-hidden="true">·</span>
                <span>Kualitas HD jernih</span>
                <span aria-hidden="true">·</span>
                <span>Aman untuk HP &amp; komputer</span>
              </div>
            </div>

            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="rounded-2xl overflow-hidden bg-slate-200 border border-slate-200/80 shadow-sm aspect-[4/3] lg:aspect-[4/4.2] lg:max-h-[520px] w-full relative">
                {!heroImageFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Seorang ayah tersenyum sambil menonton video di ponsel"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#CCFBF1] via-slate-100 to-slate-200 flex items-center justify-center p-8 text-center">
                    <p className="text-lg font-bold text-slate-800">
                      Mudah digunakan kapan saja di HP maupun komputer.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <PlatformGuide guideImageSrc={GUIDE_IMAGE} />

        <HistorySection
          items={history}
          onReuseLink={handleReuseLink}
          onDeleteItem={handleDeleteHistory}
          onClearAll={handleClearHistory}
        />

        <HelpSection />
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">Simpan Video</p>
          <div className="flex items-center gap-6">
            <a href="#unduh" className="hover:text-slate-900 transition-colors">
              Unduh
            </a>
            <a href="#cara-pakai" className="hover:text-slate-900 transition-colors">
              Cara Pakai
            </a>
            <a href="#riwayat" className="hover:text-slate-900 transition-colors">
              Riwayat
            </a>
            <a href="#bantuan" className="hover:text-slate-900 transition-colors">
              Bantuan
            </a>
          </div>
          <p className="text-slate-500">Hanya untuk penggunaan pribadi</p>
        </div>
      </footer>
    </div>
  );
}
