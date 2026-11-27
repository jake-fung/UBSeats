import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import * as service from '@/supabase/services/supabaseService';
import { makeBuilding, makeRoom } from '@/test/fixtures';
import { useBuildings } from './useBuildings';

describe('useBuildings', () => {
  it('hands the map the same buildings across an availability poll it does not filter by', async () => {
    vi.mocked(service.fetchBuildings).mockResolvedValue([makeBuilding({ rooms: [makeRoom()] })]);
    vi.mocked(service.fetchRoomAvailability)
      .mockResolvedValueOnce(new Map())
      .mockResolvedValueOnce(
        new Map([
          [
            'room-1',
            {
              isAvailableNow: true,
              availableUntil: null,
              nextAvailableAt: null,
              checkedAt: null,
              scrapedAt: null,
              slots: [],
            },
          ],
        ]),
      );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useBuildings({}, ''), { wrapper });
    await waitFor(() => expect(result.current.buildings).toHaveLength(1));
    await waitFor(() => expect(service.fetchRoomAvailability).toHaveBeenCalledTimes(1));
    const first = result.current.buildings;

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ['room-availability'] });
      await new Promise((resolve) => setTimeout(resolve, 0)); // React Query notifies on a timeout
    });

    expect(service.fetchRoomAvailability).toHaveBeenCalledTimes(2);
    expect(result.current.buildings).toBe(first);
  });
});
