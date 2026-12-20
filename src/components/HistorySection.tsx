import { useState } from 'react';
import { RotateCcw, Trash2, Film } from 'lucide-react';
import type { HistoryItem } from '../utils/history.ts';
import { filterHistory, formatIndonesianDate } from '../utils/history.ts';
import { PLATFORM_DETAILS, PLATFORM_ORDER, formatDuration } from '../utils/videoUrl.ts';
import type { PlatformId } from '../utils/videoUrl.ts';

interface HistorySectionProps {
  items: HistoryItem[];
  onReuseLink: (sourceUrl: string) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}

export function HistorySection({
  items,
  onReuseLink,
  onDeleteItem,
  onClearAll,
}: HistorySectionProps) {
  const [filter, setFilter] = useState<PlatformId | 'all'>('all');
  const visibleItems = filterHistory(items, filter);

  return (
    <section
      id="riwayat"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 border-t border-slate-200/80"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Riwayat Unduhan
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Catatan video yang pernah disimpan dari perangkat ini.
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors self-start sm:self-auto whitespace-nowrap cursor-pointer"
          >
            Hapus Semua
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className="mt-6 inline-flex flex-wrap gap-1.5 p-1.5 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            Semua ({items.length})
          </button>
          {PLATFORM_ORDER.map((id) => {
            const count = filterHistory(items, id).length;
            if (count === 0) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {PLATFORM_DETAILS[id].shortName} ({count})
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-6 bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 sm:p-12 text-center">
            <Film className="w-8 h-8 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Belum ada riwayat unduhan
            </h3>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-md mx-auto">
              Video yang Bapak unduh nanti akan otomatis tercatat di sini supaya mudah diambil ulang kapan saja.
            </p>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-base text-slate-600">
              Belum ada riwayat dari {filter === 'all' ? 'aplikasi ini' : PLATFORM_DETAILS[filter].name}.
            </p>
          </div>
        ) : (
          <ul data-testid="history-list" className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              const duration = formatDuration(item.durationSec);
              return (
                <li
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-500">
                      <span className="font-semibold text-[#0F766E]">
                        {PLATFORM_DETAILS[item.platform].name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.qualityLabel}</span>
                      {duration && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{duration}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatIndonesianDate(item.downloadedAt)}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 truncate">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 truncate">{item.author}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReuseLink(item.sourceUrl)}
                      aria-label={`Ambil ulang '${item.title}'`}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Ambil Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Hapus '${item.title}'`}
                      className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
