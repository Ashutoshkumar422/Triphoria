'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { HotelComparisonResult, HotelSearchInput } from '@hotel-rate-comparator/shared';
import {
  ApiClientError,
  getSearchHotelsStatus,
  postCancelSearch,
  postSearchHotels,
} from '../lib/api';
import type {
  RecentSearchItem,
  SearchErrorState,
  SearchLifecycleState,
  UseHotelSearchResult,
} from '../types';

const HISTORY_STORAGE_KEY = 'triprate_recent_searches_v1';
const POLL_INTERVAL_MS = 400;
const MAX_POLL_DURATION_MS = 35000;
const MAX_HISTORY_ITEMS = 6;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function mapFailureError(code: string, message: string, workflowId?: string): SearchErrorState {
  switch (code) {
    case 'NO_HOTELS_FOUND':
      return {
        code,
        title: 'No hotels available',
        message: message || 'Neither supplier returned hotels for your selected dates and city.',
        workflowId,
      };
    case 'ALL_SUPPLIERS_FAILED':
      return {
        code,
        title: 'All suppliers failed',
        message: message || 'Both Supplier A and Supplier B failed to respond. Please try again.',
        workflowId,
      };
    case 'WORKFLOW_TIMEOUT':
      return {
        code,
        title: 'Search timed out',
        message: message || 'The hotel rate workflow exceeded its execution time limit.',
        workflowId,
      };
    case 'BACKEND_UNAVAILABLE':
    case 'TEMPORAL_UNAVAILABLE':
      return {
        code,
        title: 'Service unavailable',
        message,
        workflowId,
      };
    default:
      return {
        code,
        title: 'Unable to complete search',
        message,
        workflowId,
      };
  }
}

export function useHotelSearch(): UseHotelSearchResult {
  const [state, setState] = useState<SearchLifecycleState>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [lastParams, setLastParams] = useState<HotelSearchInput | null>(null);
  const [result, setResult] = useState<HotelComparisonResult | null>(null);
  const [error, setError] = useState<SearchErrorState | null>(null);
  const [history, setHistory] = useState<RecentSearchItem[]>([]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const isSearchingRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as RecentSearchItem[];
        if (Array.isArray(parsed)) {
          setHistory(parsed.slice(0, MAX_HISTORY_ITEMS));
        }
      }
    } catch {
      // Ignore storage errors in restricted browsers.
    }

    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const persistHistory = useCallback((item: RecentSearchItem) => {
    setHistory((prev) => {
      const filtered = prev.filter(
        (existing) =>
          !(
            existing.city.toLowerCase() === item.city.toLowerCase() &&
            existing.checkIn === item.checkIn &&
            existing.checkOut === item.checkOut
          ),
      );
      const next = [item, ...filtered].slice(0, MAX_HISTORY_ITEMS);
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors.
      }
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const resetResults = useCallback(() => {
    setState('idle');
    setStatusMessage('');
    setResult(null);
    setError(null);
    setWorkflowId(null);
  }, []);

  const startSearch = useCallback(
    async (input: HotelSearchInput) => {
      if (isSearchingRef.current) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      isSearchingRef.current = true;

      setState('submitting');
      setStatusMessage('Starting Temporal hotel comparison workflow...');
      setError(null);
      setResult(null);
      setLastParams(input);
      setWorkflowId(null);

      let currentWorkflowId: string | undefined;

      try {
        const startRes = await postSearchHotels(input, controller.signal);
        const activeWorkflowId = startRes.workflowId;
        currentWorkflowId = activeWorkflowId;
        setWorkflowId(activeWorkflowId);
        setState('polling');
        setStatusMessage('Querying Supplier A & Supplier B in parallel...');

        const startedAt = Date.now();

        while (!controller.signal.aborted) {
          if (Date.now() - startedAt > MAX_POLL_DURATION_MS) {
            setState('error');
            setError(
              mapFailureError(
                'WORKFLOW_TIMEOUT',
                'Polling timed out while waiting for hotel rates.',
                activeWorkflowId,
              ),
            );
            setStatusMessage('');
            return;
          }

          await sleep(POLL_INTERVAL_MS, controller.signal);

          const statusRes = await getSearchHotelsStatus(activeWorkflowId, controller.signal);

          if (statusRes.status === 'RUNNING') {
            setStatusMessage('Comparing rates and checking supplier SLAs...');
            continue;
          }

          if (statusRes.status === 'CANCELLED') {
            setState('cancelled');
            setStatusMessage('Search cancelled.');
            setError({
              code: 'WORKFLOW_CANCELLED',
              title: 'Search cancelled',
              message:
                statusRes.error?.message ||
                'Your hotel rate search was cancelled before completion.',
              workflowId: activeWorkflowId,
            });
            return;
          }

          if (
            statusRes.status === 'FAILED' ||
            statusRes.status === 'TIMED_OUT' ||
            statusRes.status === 'TERMINATED'
          ) {
            const errCode = statusRes.error?.code || 'WORKFLOW_FAILED';
            const errMsg = statusRes.error?.message || 'Workflow execution failed.';
            setState('error');
            setStatusMessage('');
            setError(mapFailureError(errCode, errMsg, activeWorkflowId));
            return;
          }

          if (statusRes.status === 'COMPLETED' && statusRes.result) {
            setResult(statusRes.result);

            if (statusRes.result.success && statusRes.result.bestHotel) {
              setState('success');
              setStatusMessage('Best available rate found.');
              persistHistory({
                id: activeWorkflowId,
                city: input.city,
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                searchedAt: statusRes.result.metadata.completedAt,
                bestPrice: statusRes.result.bestHotel.price,
                bestSupplier: statusRes.result.bestHotel.supplier,
                bestHotelName: statusRes.result.bestHotel.name,
              });
            } else {
              setState('error');
              setStatusMessage('');
              setError(
                mapFailureError(
                  statusRes.result.errorCode || 'NO_HOTELS_FOUND',
                  statusRes.result.errorMessage || 'No hotels available.',
                  activeWorkflowId,
                ),
              );
            }
            return;
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiClientError) {
          setState('error');
          setStatusMessage('');
          setError(mapFailureError(err.code, err.message, currentWorkflowId));
          return;
        }
        setState('error');
        setStatusMessage('');
        setError(
          mapFailureError(
            'UNKNOWN_ERROR',
            'An unexpected error occurred while searching for hotels.',
            currentWorkflowId,
          ),
        );
      } finally {
        isSearchingRef.current = false;
      }
    },
    [persistHistory],
  );

  const cancelSearch = useCallback(async () => {
    if (!workflowId || (state !== 'polling' && state !== 'submitting')) {
      return;
    }

    setState('cancelling');
    setStatusMessage('Cancelling workflow and outstanding supplier requests...');

    try {
      await postCancelSearch(workflowId);
      // Let polling observe CANCELLED state, or abort after a brief confirmation if needed.
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'WORKFLOW_ALREADY_COMPLETED') {
        // Polling loop will pick up the completed result on next tick.
        return;
      }
      abortControllerRef.current?.abort();
      isSearchingRef.current = false;
      setState('cancelled');
      setStatusMessage('Search cancelled.');
      setError({
        code: 'WORKFLOW_CANCELLED',
        title: 'Search cancelled',
        message: 'Cancellation requested for the active hotel search.',
        workflowId,
      });
    }
  }, [state, workflowId]);

  return {
    state,
    statusMessage,
    workflowId,
    lastParams,
    result,
    error,
    history,
    isSearching: state === 'submitting' || state === 'polling' || state === 'cancelling',
    startSearch,
    cancelSearch,
    clearHistory,
    resetResults,
  };
}
