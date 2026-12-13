import type {
  ApiErrorResponse,
  CancelSearchResponse,
  HotelSearchInput,
  SearchHotelsStartResponse,
  SearchHotelsStatusResponse,
} from '@hotel-rate-comparator/shared';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return (configured && configured.length > 0 ? configured : 'http://localhost:4000').replace(
    /\/+$/,
    '',
  );
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      'Unable to reach the TripRate backend service. Please verify the API server is running.',
      0,
      'BACKEND_UNAVAILABLE',
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const apiErr = body as ApiErrorResponse | null;
    throw new ApiClientError(
      apiErr?.error?.message || `Request failed with HTTP ${response.status}.`,
      response.status,
      apiErr?.error?.code || 'HTTP_ERROR',
      apiErr?.error?.details,
    );
  }

  return body as T;
}

export async function postSearchHotels(
  input: HotelSearchInput,
  signal?: AbortSignal,
): Promise<SearchHotelsStartResponse> {
  return requestJson<SearchHotelsStartResponse>('/api/search-hotels', {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function getSearchHotelsStatus(
  workflowId: string,
  signal?: AbortSignal,
): Promise<SearchHotelsStatusResponse> {
  return requestJson<SearchHotelsStatusResponse>(
    `/api/search-hotels/${encodeURIComponent(workflowId)}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function postCancelSearch(
  workflowId: string,
  signal?: AbortSignal,
): Promise<CancelSearchResponse> {
  return requestJson<CancelSearchResponse>(
    `/api/search-hotels/${encodeURIComponent(workflowId)}/cancel`,
    {
      method: 'POST',
      signal,
    },
  );
}

