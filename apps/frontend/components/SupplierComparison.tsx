import { AlertTriangle, CheckCircle2, Clock, Hotel, Inbox } from 'lucide-react';
import {
  formatCurrency,
  type RankedHotelOffer,
  type SupplierExecutionResult,
} from '@hotel-rate-comparator/shared';

interface SupplierComparisonProps {
  supplierResults: SupplierExecutionResult[];
  bestHotel: RankedHotelOffer | null;
}

function getStatusBadge(status: SupplierExecutionResult['status']) {
  switch (status) {
    case 'SUCCESS':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Success
        </span>
      );
    case 'EMPTY':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
          <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
          No Inventory
        </span>
      );
    case 'TIMEOUT':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Timed Out (&gt;5s)
        </span>
      );
    case 'FAILED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Failed
        </span>
      );
  }
}

export function SupplierComparison({ supplierResults, bestHotel }: SupplierComparisonProps) {
  if (!supplierResults.length) {
    return null;
  }

  return (
    <section aria-labelledby="comparison-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="comparison-heading" className="text-lg font-semibold text-slate-900">
          Side-by-Side Supplier Comparison
        </h2>
        <span className="text-xs text-slate-500">Executed in parallel via Temporal activities</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {supplierResults.map((supplierRes) => {
          const isWinner =
            Boolean(bestHotel) && bestHotel?.supplier === supplierRes.supplier;

          return (
            <div
              key={supplierRes.supplier}
              className={`rounded-xl border bg-white p-5 shadow-sm ${
                isWinner ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {supplierRes.supplier}
                  </h3>
                  {isWinner && (
                    <span className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      Lowest Rate
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(supplierRes.status)}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span>Response time: {supplierRes.durationMs} ms</span>
                {supplierRes.attempts && supplierRes.attempts > 1 ? (
                  <span className="font-medium text-amber-700">
                    Succeeded on attempt {supplierRes.attempts}
                  </span>
                ) : null}
              </div>

              {supplierRes.status === 'SUCCESS' && supplierRes.hotels.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {supplierRes.hotels.map((hotel) => {
                    const isCheapestForSupplier =
                      supplierRes.cheapestHotel?.hotelId === hotel.hotelId &&
                      supplierRes.cheapestHotel?.price === hotel.price;

                    return (
                      <li
                        key={`${supplierRes.supplier}-${hotel.hotelId}`}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
                          isCheapestForSupplier
                            ? 'border-blue-100 bg-blue-50/40'
                            : 'border-slate-100 bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Hotel
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            <p className="truncate text-sm font-medium text-slate-900">
                              {hotel.name}
                            </p>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {hotel.hotelId} · {hotel.city}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-slate-900">
                            {formatCurrency(hotel.price, hotel.currency)}
                          </p>
                          {isCheapestForSupplier && (
                            <span className="text-[11px] font-medium text-blue-700">
                              Cheapest here
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : supplierRes.status === 'EMPTY' ? (
                <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  No rooms available from {supplierRes.supplier} for these dates.
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-red-100 bg-red-50/60 p-4 text-sm text-red-800">
                  <p className="font-medium">
                    {supplierRes.status === 'TIMEOUT'
                      ? 'Supplier timed out'
                      : 'Supplier request failed'}
                  </p>
                  <p className="mt-1 text-xs text-red-700">
                    {supplierRes.errorMessage || 'No rates could be retrieved from this supplier.'}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

