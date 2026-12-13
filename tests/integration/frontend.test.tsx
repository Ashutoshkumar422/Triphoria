// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import HomePage from '../../apps/frontend/app/page';

describe('TripRate Frontend Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates invalid city and invalid date range before submitting', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<HomePage />);

    const cityInput = screen.getByLabelText(/destination city/i);
    fireEvent.change(cityInput, { target: { value: '1234' } });

    const checkInInput = screen.getByLabelText(/check-in date/i);
    const checkOutInput = screen.getByLabelText(/check-out date/i);
    fireEvent.change(checkInInput, { target: { value: '2026-12-25' } });
    fireEvent.change(checkOutInput, { target: { value: '2026-12-20' } });

    fireEvent.click(screen.getByRole('button', { name: /search rates/i }));

    expect(await screen.findByText(/city must contain valid alphabetic characters/i)).toBeInTheDocument();
    expect(screen.getByText(/check-out date must be later than check-in date/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('displays loading state, polls workflow, and renders best rate + supplier comparison', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            workflowId: 'wf-ui-1',
            status: 'RUNNING',
            searchParams: { city: 'Delhi', checkIn: '2026-12-20', checkOut: '2026-12-23' },
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            workflowId: 'wf-ui-1',
            status: 'COMPLETED',
            result: {
              success: true,
              bestHotel: {
                hotelId: 'HOTEL_101',
                name: 'Hotel Sunrise',
                price: 4200,
                currency: 'INR',
                city: 'Delhi',
                supplier: 'Supplier B',
              },
              supplierResults: [
                {
                  supplier: 'Supplier A',
                  status: 'SUCCESS',
                  durationMs: 110,
                  hotels: [{ hotelId: 'HOTEL_101', name: 'Hotel Sunrise', price: 4500, currency: 'INR', city: 'Delhi' }],
                  cheapestHotel: { hotelId: 'HOTEL_101', name: 'Hotel Sunrise', price: 4500, currency: 'INR', city: 'Delhi', supplier: 'Supplier A' },
                },
                {
                  supplier: 'Supplier B',
                  status: 'SUCCESS',
                  durationMs: 140,
                  hotels: [{ hotelId: 'HOTEL_101', name: 'Hotel Sunrise', price: 4200, currency: 'INR', city: 'Delhi' }],
                  cheapestHotel: { hotelId: 'HOTEL_101', name: 'Hotel Sunrise', price: 4200, currency: 'INR', city: 'Delhi', supplier: 'Supplier B' },
                },
              ],
              metadata: {
                workflowId: 'wf-ui-1',
                city: 'Delhi',
                checkIn: '2026-12-20',
                checkOut: '2026-12-23',
                completedAt: '2026-12-13T12:00:00.000Z',
                partialSuccess: false,
                tieBreakApplied: false,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /search rates/i }));

    expect(await screen.findByText(/starting temporal hotel comparison workflow/i)).toBeInTheDocument();
    expect(await screen.findByText(/best available rate/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hotel Sunrise' })).toBeInTheDocument();
    expect(screen.getByText(/side-by-side supplier comparison/i)).toBeInTheDocument();
  });

  it('displays clear error message when backend is unavailable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /search rates/i }));

    expect(await screen.findByText(/service unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/unable to reach the triprate backend service/i)).toBeInTheDocument();
  });

  it('supports user cancellation mid-flight', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/search-hotels') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            workflowId: 'wf-cancel-1',
            status: 'RUNNING',
            searchParams: { city: 'Delhi', checkIn: '2026-12-20', checkOut: '2026-12-23' },
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/cancel')) {
        return new Response(
          JSON.stringify({
            workflowId: 'wf-cancel-1',
            status: 'CANCELLING',
            message: 'Cancellation requested.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          workflowId: 'wf-cancel-1',
          status: 'CANCELLED',
          error: { code: 'WORKFLOW_CANCELLED', message: 'Hotel search was cancelled by the user.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /search rates/i }));

    const cancelButton = await screen.findByRole('button', { name: /cancel search/i });
    fireEvent.click(cancelButton);

    await waitFor(() => {
      expect(screen.getByText(/search cancelled/i)).toBeInTheDocument();
    });
  });
});

