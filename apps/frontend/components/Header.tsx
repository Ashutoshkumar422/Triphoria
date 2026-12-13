import { Building2, Workflow } from 'lucide-react';

export function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-bold tracking-tight text-slate-900">TripRate</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
                Temporal Powered
              </span>
            </div>
            <p className="text-xs text-slate-500">Smart Hotel Rate Comparator</p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#search-section" className="transition-colors hover:text-blue-600">
            Search Rates
          </a>
          <a href="#results-section" className="transition-colors hover:text-blue-600">
            Comparison
          </a>
          <a href="#history-section" className="transition-colors hover:text-blue-600">
            Recent Searches
          </a>
        </nav>
      </div>
    </header>
  );
}

