import type { HotelComparisonResult, HotelSearchInput } from '@hotel-rate-comparator/shared';

export type SearchLifecycleState =
  | 'idle'
  | 'submitting'
  | 'polling'
  | 'cancelling'
  | 'success'
  | 'error'
  | 'cancelled';

export interface SearchErrorState {
  code: string;
  title: string;
  message: string;
  workflowId?: string;
}

export interface RecentSearchItem {
  id: string;
  city: string;
  checkIn: string;
  checkOut: string;
  searchedAt: string;
  bestPrice?: number;
  bestSupplier?: string;
  bestHotelName?: string;
}

export interface UseHotelSearchResult {
  state: SearchLifecycleState;
  statusMessage: string;
  workflowId: string | null;
  lastParams: HotelSearchInput | null;
  result: HotelComparisonResult | null;
  error: SearchErrorState | null;
  history: RecentSearchItem[];
  isSearching: boolean;
  startSearch: (input: HotelSearchInput) => Promise<void>;
  cancelSearch: () => Promise<void>;
  clearHistory: () => void;
  resetResults: () => void;
}

