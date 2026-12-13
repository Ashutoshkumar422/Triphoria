import { History, RotateCcw, Trash2 } from 'lucide-react';
import { formatCurrency, type HotelSearchInput } from '@hotel-rate-comparator/shared';
import type { RecentSearchItem } from '../types';

interface SearchHistoryProps {
  history: RecentSearchItem[];
  disabled?: boolean;
  onSelect: (input: HotelSearchInput) => void;
  onClear: () => void;
}

export function SearchHistory({ history, disabled, onSelect, onClear }: SearchHistoryProps) {
  return (
    <section
      id="history-section"
      aria-labelledby="history-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h2 id="history-heading" className="text-base font-semibold text-slate-900">
            Recent Searches
          </h2>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          Your completed hotel rate searches will appear here for quick re-comparison.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {history.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onSelect({
                    city: item.city,
                    checkIn: item.checkIn,
                    checkOut: item.checkOut,
                  })
                }
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{item.city}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.checkIn} → {item.checkOut}
                  </p>
                  {item.bestPrice !== undefined && (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      {formatCurrency(item.bestPrice)} · {item.bestSupplier}
                    </p>
                  )}
                </div>
                <RotateCcw className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

