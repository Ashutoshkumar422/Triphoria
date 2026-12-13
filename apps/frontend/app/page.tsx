'use client';

import { useState } from 'react';
import { Compass, ShieldCheck, Zap } from 'lucide-react';
import type { HotelSearchInput } from '@hotel-rate-comparator/shared';
import { BestRateCard } from '../components/BestRateCard';
import { FailureStateCard } from '../components/FailureStateCard';
import { Header } from '../components/Header';
import { SearchForm } from '../components/SearchForm';
import { SearchHistory } from '../components/SearchHistory';
import { SupplierComparison } from '../components/SupplierComparison';
import { useHotelSearch } from '../hooks/useHotelSearch';

export default function HomePage() {
  const {
    state,
    statusMessage,
    workflowId,
    lastParams,
    result,
    error,
    history,
    isSearching,
    startSearch,
    cancelSearch,
    clearHistory,
  } = useHotelSearch();

  const [prefillInput, setPrefillInput] = useState<HotelSearchInput | null>(null);

  const handleRetry = () => {
    if (lastParams) {
      void startSearch(lastParams);
    }
  };

  const handleSelectHistory = (input: HotelSearchInput) => {
    setPrefillInput(input);
    void startSearch(input);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <SearchForm
          isSearching={isSearching}
          statusMessage={statusMessage}
          workflowId={workflowId}
          initialValues={prefillInput}
          onSubmit={startSearch}
          onCancel={cancelSearch}
        />

        <div id="results-section" className="space-y-6">
          {state === 'idle' && (
            <section
              aria-label="How TripRate works"
              className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-3"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Parallel Supplier Fetch</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Queries Supplier A and Supplier B concurrently inside a single Temporal
                    workflow.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Retries & 5s Timeout SLA</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Transient supplier errors retry with exponential backoff while slow suppliers
                    are cancelled at 5 seconds.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Deterministic Best Rate
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Returns the lowest verified rate across suppliers, choosing Supplier A
                    deterministically on ties.
                  </p>
                </div>
              </div>
            </section>
          )}

          {error && <FailureStateCard error={error} onRetry={lastParams ? handleRetry : undefined} />}

          {result?.success && result.bestHotel && <BestRateCard result={result} />}

          {result && (
            <SupplierComparison
              supplierResults={result.supplierResults}
              bestHotel={result.bestHotel}
            />
          )}
        </div>

        <SearchHistory
          history={history}
          disabled={isSearching}
          onSelect={handleSelectHistory}
          onClear={clearHistory}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        TripRate — Smart Hotel Rate Comparator · Built with Next.js, Express, TypeScript &amp;
        Temporal.io
      </footer>
    </div>
  );
}

