import type {
  HotelOffer,
  RankedHotelOffer,
  SupplierExecutionResult,
  SupplierName,
} from '../types/hotel';

/**
 * Validates and sanitizes raw hotel objects, rejecting invalid, negative, zero,
 * or non-finite prices so corrupt supplier payloads never poison rate comparison.
 */
export function filterValidHotels(rawHotels: unknown[]): HotelOffer[] {
  const valid: HotelOffer[] = [];

  for (const item of rawHotels) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const candidate = item as Partial<HotelOffer>;
    if (
      typeof candidate.hotelId !== 'string' ||
      candidate.hotelId.trim().length === 0 ||
      typeof candidate.name !== 'string' ||
      candidate.name.trim().length === 0 ||
      typeof candidate.price !== 'number' ||
      !Number.isFinite(candidate.price) ||
      candidate.price <= 0 ||
      typeof candidate.city !== 'string' ||
      candidate.city.trim().length === 0
    ) {
      continue;
    }

    valid.push({
      hotelId: candidate.hotelId.trim(),
      name: candidate.name.trim(),
      price: candidate.price,
      currency:
        typeof candidate.currency === 'string' && candidate.currency.trim().length > 0
          ? candidate.currency.trim().toUpperCase()
          : 'INR',
      city: candidate.city.trim(),
    });
  }

  return valid;
}

/**
 * Selects the cheapest valid hotel from a single supplier's list.
 * Breaks equal-price ties deterministically by hotelId ascending.
 */
export function selectCheapestFromSupplier(
  supplier: SupplierName,
  hotels: HotelOffer[],
): RankedHotelOffer | null {
  const valid = filterValidHotels(hotels);
  if (valid.length === 0) {
    return null;
  }

  let best = valid[0];
  for (let i = 1; i < valid.length; i += 1) {
    const current = valid[i];
    if (
      current.price < best.price ||
      (current.price === best.price && current.hotelId.localeCompare(best.hotelId) < 0)
    ) {
      best = current;
    }
  }

  return {
    ...best,
    supplier,
  };
}

/**
 * Compares all supplier results and deterministically selects the lowest rate.
 * When Supplier A and Supplier B tie on price, Supplier A is always selected.
 */
export function selectBestHotel(supplierResults: SupplierExecutionResult[]): {
  bestHotel: RankedHotelOffer | null;
  tieBreakApplied: boolean;
} {
  const supplierPriority: Record<SupplierName, number> = {
    'Supplier A': 0,
    'Supplier B': 1,
  };

  const candidates: RankedHotelOffer[] = [];
  for (const res of supplierResults) {
    if (res.status !== 'SUCCESS') {
      continue;
    }
    const cheapest = selectCheapestFromSupplier(res.supplier, res.hotels);
    if (cheapest) {
      candidates.push(cheapest);
    }
  }

  if (candidates.length === 0) {
    return { bestHotel: null, tieBreakApplied: false };
  }

  candidates.sort((a, b) => {
    if (a.price !== b.price) {
      return a.price - b.price;
    }
    return supplierPriority[a.supplier] - supplierPriority[b.supplier];
  });

  const bestHotel = candidates[0];
  const tieBreakApplied =
    candidates.length > 1 && candidates[1].price === bestHotel.price;

  return { bestHotel, tieBreakApplied };
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  if (!Number.isFinite(amount)) {
    return '—';
  }
  const normalized = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(normalized === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: normalized,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${normalized} ${amount.toLocaleString()}`;
  }
}

