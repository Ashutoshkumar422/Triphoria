import { Award, Building, CalendarDays, CheckCircle2, Info, MapPin } from 'lucide-react';
import { formatCurrency, type HotelComparisonResult } from '@hotel-rate-comparator/shared';

interface BestRateCardProps {
  result: HotelComparisonResult;
}

export function BestRateCard({ result }: BestRateCardProps) {
  const { bestHotel, metadata } = result;
  if (!bestHotel) {
    return null;
  }

  return (
    <section
      aria-label="Best available hotel rate"
      className="rounded-xl border border-emerald-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              Best Available Rate
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              {bestHotel.supplier}
            </span>
            {metadata.tieBreakApplied && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                Tie-break: Supplier A selected
              </span>
            )}
            {metadata.partialSuccess && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                Partial supplier response
              </span>
            )}
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{bestHotel.name}</h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">Hotel ID: {bestHotel.hotelId}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {bestHotel.city}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {metadata.checkIn} to {metadata.checkOut}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Building className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Booked via {bestHotel.supplier}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-start rounded-lg border border-emerald-100 bg-emerald-50/50 px-5 py-4 sm:items-end">
          <span className="text-xs font-medium uppercase tracking-wider text-emerald-700">
            Lowest Rate
          </span>
          <span className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            {formatCurrency(bestHotel.price, bestHotel.currency)}
          </span>
          <span className="mt-1 text-xs font-medium text-slate-600">
            per night · {bestHotel.supplier}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="font-mono">Workflow ID: {metadata.workflowId}</span>
        <span>Completed: {new Date(metadata.completedAt).toLocaleString()}</span>
      </div>
    </section>
  );
}

