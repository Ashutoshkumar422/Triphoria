import { AlertCircle, Ban, Clock, RefreshCw, SearchX, ServerCrash } from 'lucide-react';
import type { SearchErrorState } from '../types';

interface FailureStateCardProps {
  error: SearchErrorState;
  onRetry?: () => void;
}

export function FailureStateCard({ error, onRetry }: FailureStateCardProps) {
  const isCancelled = error.code === 'WORKFLOW_CANCELLED';
  const isEmpty = error.code === 'NO_HOTELS_FOUND';
  const isTimeout = error.code === 'WORKFLOW_TIMEOUT';
  const isBackendDown =
    error.code === 'BACKEND_UNAVAILABLE' || error.code === 'TEMPORAL_UNAVAILABLE';

  let Icon = AlertCircle;
  let accentClass = 'border-red-200 bg-red-50/70 text-red-900';
  let iconClass = 'text-red-600 bg-red-100';

  if (isCancelled) {
    Icon = Ban;
    accentClass = 'border-slate-200 bg-slate-50 text-slate-900';
    iconClass = 'text-slate-600 bg-slate-200';
  } else if (isEmpty) {
    Icon = SearchX;
    accentClass = 'border-amber-200 bg-amber-50/70 text-amber-950';
    iconClass = 'text-amber-700 bg-amber-100';
  } else if (isTimeout) {
    Icon = Clock;
    accentClass = 'border-amber-200 bg-amber-50/70 text-amber-950';
    iconClass = 'text-amber-700 bg-amber-100';
  } else if (isBackendDown) {
    Icon = ServerCrash;
  }

  return (
    <div
      role="alert"
      className={`rounded-xl border p-6 shadow-sm ${accentClass}`}
    >
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold">{error.title}</h2>
            <p className="mt-1 text-sm opacity-90">{error.message}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs opacity-75">
              <span>Code: {error.code}</span>
              {error.workflowId && <span>Workflow: {error.workflowId}</span>}
            </div>
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try Again
          </button>
        )}
      </div>
    </div>
  );
}

