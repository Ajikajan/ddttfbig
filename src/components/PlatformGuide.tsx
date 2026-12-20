import { useState } from 'react';
import { PLATFORM_DETAILS, PLATFORM_ORDER } from '../utils/videoUrl.ts';
import type { PlatformId } from '../utils/videoUrl.ts';

interface PlatformGuideProps {
  guideImageSrc: string;
}

export function PlatformGuide({ guideImageSrc }: PlatformGuideProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId>('tiktok');
  const [imageFailed, setImageFailed] = useState(false);

  const activeInfo = PLATFORM_DETAILS[selectedPlatform];

  return (
    <section
      id="cara-pakai"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 border-t border-slate-200/80"
    >
      <div className="max-w-2xl">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Cara Simpan Video dengan Mudah
        </h2>
        <p className="mt-2.5 text-base text-slate-600 leading-relaxed">
          Pilih aplikasi tempat Bapak menemukan video, lalu ikuti empat langkah singkat ini.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Pilih platform panduan"
        className="mt-7 inline-flex flex-wrap gap-1.5 p-1.5 bg-slate-200/70 rounded-xl"
      >
        {PLATFORM_ORDER.map((id) => {
          const isActive = selectedPlatform === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedPlatform(id)}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-sm sm:text-base font-semibold transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                isActive
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {PLATFORM_DETAILS[id].shortName}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8">
          <p className="text-sm font-medium text-[#0F766E]">
            Panduan {activeInfo.name}
          </p>
          <p className="mt-1 text-sm text-slate-500 break-words">
            {activeInfo.exampleHint}
          </p>

          <ol className="mt-6 divide-y divide-slate-100">
            {activeInfo.steps.map((step, index) => (
              <li
                key={step.title}
                className="py-4 first:pt-0 last:pb-0 flex items-start gap-4"
              >
                <span className="font-display text-lg font-bold text-[#0F766E] tabular-nums w-8 shrink-0">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm sm:text-base text-slate-600 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 overflow-hidden flex flex-col">
          <div className="aspect-[16/9] lg:aspect-auto lg:flex-1 bg-[#F7F8FA] overflow-hidden">
            {!imageFailed ? (
              <img
                src={guideImageSrc}
                alt="Ilustrasi langkah menyimpan video dari ponsel"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full min-h-[200px] bg-gradient-to-br from-[#F0FDFA] to-slate-100 flex items-center justify-center p-6 text-center">
                <p className="text-base font-semibold text-slate-700">
                  Salin link · Tempel · Simpan HD
                </p>
              </div>
            )}
          </div>
          <div className="p-6 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              Tips Agar Cepat Tersimpan
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Kalau Bapak menerima video lewat WhatsApp dari teman, buka dulu videonya di aplikasi aslinya (TikTok, IG, FB, atau YouTube) lalu tekan Bagikan dan Salin Tautan.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
