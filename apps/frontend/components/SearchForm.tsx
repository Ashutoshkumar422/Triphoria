'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { Calendar, Loader2, MapPin, Search, XCircle } from 'lucide-react';
import {
  formatLocalDateISO,
  searchHotelsSchema,
  type HotelSearchInput,
} from '@hotel-rate-comparator/shared';

interface SearchFormProps {
  isSearching: boolean;
  statusMessage: string;
  workflowId: string | null;
  initialValues?: HotelSearchInput | null;
  onSubmit: (input: HotelSearchInput) => Promise<void> | void;
  onCancel: () => Promise<void> | void;
}

type FieldErrors = Partial<Record<'city' | 'checkIn' | 'checkOut', string>>;

const POPULAR_CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Goa', 'Jaipur'];

function addDaysISO(baseDate: Date, days: number): string {
  const copy = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days);
  return formatLocalDateISO(copy);
}

export function SearchForm({
  isSearching,
  statusMessage,
  workflowId,
  initialValues,
  onSubmit,
  onCancel,
}: SearchFormProps) {
  const today = formatLocalDateISO(new Date());
  const defaultCheckIn = addDaysISO(new Date(), 1);
  const defaultCheckOut = addDaysISO(new Date(), 4);

  const [city, setCity] = useState(initialValues?.city ?? 'Delhi');
  const [checkIn, setCheckIn] = useState(initialValues?.checkIn ?? defaultCheckIn);
  const [checkOut, setCheckOut] = useState(initialValues?.checkOut ?? defaultCheckOut);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const cityErrorId = useId();
  const checkInErrorId = useId();
  const checkOutErrorId = useId();

  useEffect(() => {
    if (initialValues) {
      setCity(initialValues.city);
      setCheckIn(initialValues.checkIn);
      setCheckOut(initialValues.checkOut);
      setFieldErrors({});
    }
  }, [initialValues]);

  const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSearching) {
      return;
    }

    const parsed = searchHotelsSchema.safeParse({
      city,
      checkIn,
      checkOut,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'city' || key === 'checkIn' || key === 'checkOut') {
          if (!nextErrors[key]) {
            nextErrors[key] = issue.message;
          }
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    await onSubmit({
      city: parsed.data.city,
      checkIn: parsed.data.checkIn,
      checkOut: parsed.data.checkOut,
    });
  };

  return (
    <section
      id="search-section"
      aria-labelledby="search-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="mb-5">
        <h1 id="search-heading" className="text-xl font-semibold text-slate-900 sm:text-2xl">
          Find the Lowest Hotel Rate
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Compare Supplier A and Supplier B in parallel with automatic retries, strict 5s SLA
          timeouts, and deterministic best-rate selection.
        </p>
      </div>

      <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="city-input" className="block text-sm font-medium text-slate-700">
              Destination City
            </label>
            <div className="relative mt-1.5">
              <MapPin
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="city-input"
                name="city"
                type="text"
                value={city}
                disabled={isSearching}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (fieldErrors.city) {
                    setFieldErrors((prev) => ({ ...prev, city: undefined }));
                  }
                }}
                placeholder="e.g. Delhi, Mumbai, Bengaluru"
                aria-invalid={Boolean(fieldErrors.city)}
                aria-describedby={fieldErrors.city ? cityErrorId : undefined}
                className={`block w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  fieldErrors.city
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-100'
                } disabled:cursor-not-allowed disabled:bg-slate-100`}
              />
            </div>
            {fieldErrors.city ? (
              <p id={cityErrorId} className="mt-1 text-xs text-red-600" role="alert">
                {fieldErrors.city}
              </p>
            ) : null}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="checkin-input" className="block text-sm font-medium text-slate-700">
              Check-in Date
            </label>
            <div className="relative mt-1.5">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="checkin-input"
                name="checkIn"
                type="date"
                min={today}
                value={checkIn}
                disabled={isSearching}
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  if (fieldErrors.checkIn) {
                    setFieldErrors((prev) => ({ ...prev, checkIn: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.checkIn)}
                aria-describedby={fieldErrors.checkIn ? checkInErrorId : undefined}
                className={`block w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.checkIn
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-100'
                } disabled:cursor-not-allowed disabled:bg-slate-100`}
              />
            </div>
            {fieldErrors.checkIn ? (
              <p id={checkInErrorId} className="mt-1 text-xs text-red-600" role="alert">
                {fieldErrors.checkIn}
              </p>
            ) : null}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="checkout-input" className="block text-sm font-medium text-slate-700">
              Check-out Date
            </label>
            <div className="relative mt-1.5">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="checkout-input"
                name="checkOut"
                type="date"
                min={checkIn || today}
                value={checkOut}
                disabled={isSearching}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  if (fieldErrors.checkOut) {
                    setFieldErrors((prev) => ({ ...prev, checkOut: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.checkOut)}
                aria-describedby={fieldErrors.checkOut ? checkOutErrorId : undefined}
                className={`block w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.checkOut
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-100'
                } disabled:cursor-not-allowed disabled:bg-slate-100`}
              />
            </div>
            {fieldErrors.checkOut ? (
              <p id={checkOutErrorId} className="mt-1 text-xs text-red-600" role="alert">
                {fieldErrors.checkOut}
              </p>
            ) : null}
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={isSearching}
              aria-busy={isSearching}
              className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-blue-400"
            >
              {isSearching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Search Rates</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Popular cities:</span>
            {POPULAR_CITIES.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isSearching}
                onClick={() => {
                  setCity(preset);
                  setFieldErrors((prev) => ({ ...prev, city: undefined }));
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  city.trim().toLowerCase() === preset.toLowerCase()
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {preset}
              </button>
            ))}
          </div>

          {isSearching && (
            <button
              type="button"
              onClick={() => void onCancel()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-300"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel Search
            </button>
          )}
        </div>

        {isSearching && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900"
          >
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
              <span className="font-medium">{statusMessage || 'Searching hotel suppliers...'}</span>
            </div>
            {workflowId && (
              <span className="font-mono text-xs text-blue-700">Workflow: {workflowId}</span>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
