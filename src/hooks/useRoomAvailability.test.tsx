import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import * as service from '@/supabase/services/supabaseService';
import type { RoomAvailability } from '@/supabase/schema';
import { useRoomAvailability, useRoomAvailabilityMap } from './useRoomAvailability';

const entry = (overrides: Partial<RoomAvailability> = {}): RoomAvailability => ({
  isAvailableNow: true,
  availableUntil: '2026-10-07T18:00:00.000Z',
  nextAvailableAt: null,
  checkedAt: '2026-10-07T16:55:00.000Z',
  scrapedAt: null,
  slots: [{ start: '2026-10-07T16:00:00.000Z', end: '2026-10-07T18:00:00.000Z', available: true }],
  ...overrides,
});

/** Each poll builds a brand-new Map, as fetchRoomAvailability does. */
const pollReturns = (...polls: Array<Record<string, RoomAvailability>>) => {
  const mock = vi.mocked(service.fetchRoomAvailability);
  polls.forEach((poll) => mock.mockResolvedValueOnce(new Map(Object.entries(structuredClone(poll)))));
};

const setup = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  // React Query notifies observers on a setTimeout(0), so let that tick run inside act too.
  const poll = () =>
    act(async () => {
      await queryClient.refetchQueries({ queryKey: ['room-availability'] });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  return { wrapper, poll };
};

describe('room availability polling', () => {
  it('keeps the same map when a poll brings nothing new', async () => {
    pollReturns({ r1: entry(), r2: entry() }, { r1: entry(), r2: entry() });
    const { wrapper, poll } = setup();
    const { result } = renderHook(useRoomAvailabilityMap, { wrapper });
    await waitFor(() => expect(result.current).toBeDefined());
    const first = result.current;

    await poll();

    expect(result.current).toBe(first);
  });

  it('reuses the entries of rooms that did not change', async () => {
    pollReturns({ r1: entry(), r2: entry() }, { r1: entry(), r2: entry({ isAvailableNow: false }) });
    const { wrapper, poll } = setup();
    const { result } = renderHook(useRoomAvailabilityMap, { wrapper });
    await waitFor(() => expect(result.current).toBeDefined());
    const first = result.current!;

    await poll();

    expect(result.current).not.toBe(first);
    expect(result.current!.get('r1')).toBe(first.get('r1'));
    expect(result.current!.get('r2')!.isAvailableNow).toBe(false);
  });

  it('does not re-render a room whose own availability did not change', async () => {
    pollReturns({ r1: entry(), r2: entry() }, { r1: entry(), r2: entry({ isAvailableNow: false }) });
    const { wrapper, poll } = setup();
    let renders = 0;
    const { result } = renderHook(
      () => {
        renders++;
        return useRoomAvailability('r1');
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current).not.toBeNull());
    const before = renders;

    await poll();

    expect(renders).toBe(before);
  });
});
