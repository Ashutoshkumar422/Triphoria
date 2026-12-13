export type SupplierName = 'Supplier A' | 'Supplier B';

export type SupplierMode = 'normal' | 'delay' | 'timeout' | 'empty' | 'error' | 'fail-n';

export type SupplierStatus = 'SUCCESS' | 'EMPTY' | 'FAILED' | 'TIMEOUT';

export type WorkflowErrorCode =
  | 'ALL_SUPPLIERS_FAILED'
  | 'NO_HOTELS_FOUND'
  | 'WORKFLOW_TIMEOUT'
  | 'WORKFLOW_CANCELLED'
  | 'INVALID_RESPONSE';

export type WorkflowRunStatus =
  | 'RUNNING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'TIMED_OUT'
  | 'TERMINATED';

export interface HotelOffer {
  hotelId: string;
  name: string;
  price: number;
  currency: string;
  city: string;
}

export interface RankedHotelOffer extends HotelOffer {
  supplier: SupplierName;
}

export interface SupplierApiResponse {
  supplier: SupplierName;
  hotels: HotelOffer[];
}

export interface SupplierExecutionResult {
  supplier: SupplierName;
  status: SupplierStatus;
  hotels: HotelOffer[];
  cheapestHotel: RankedHotelOffer | null;
  durationMs: number;
  attempts?: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface HotelSearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
  workflowId?: string;
}

export interface HotelComparisonMetadata {
  workflowId: string;
  city: string;
  checkIn: string;
  checkOut: string;
  completedAt: string;
  partialSuccess: boolean;
  tieBreakApplied: boolean;
}

export interface HotelComparisonResult {
  success: boolean;
  bestHotel: RankedHotelOffer | null;
  supplierResults: SupplierExecutionResult[];
  errorCode?: WorkflowErrorCode;
  errorMessage?: string;
  metadata: HotelComparisonMetadata;
}

export interface SearchHotelsStartResponse {
  workflowId: string;
  status: 'RUNNING';
  searchParams: {
    city: string;
    checkIn: string;
    checkOut: string;
  };
}

export interface SearchHotelsStatusResponse {
  workflowId: string;
  status: WorkflowRunStatus;
  result?: HotelComparisonResult;
  error?: {
    code: string;
    message: string;
  };
}

export interface CancelSearchResponse {
  workflowId: string;
  status: 'CANCELLING' | 'CANCELLED';
  message: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

