import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchClassroomDaySlots, fetchRoomAvailability } from '@/supabase/services/supabaseService';
import { Room, RoomAvailability } from '@/supabase/schema';
import { TimeSlot } from '@/utils/hoursUtils';
import { isSameLocalDay, toDateKey } from '@/utils/dateUtils';

const REFETCH_INTERVAL_MS = 90_000;
const CLASSROOM_DAY_STALE_MS = 5 * 60_000;

type AvailabilityMap = Map<string, RoomAvailability>;

/**
 * Structural sharing for the availability poll. React Query's default only dedupes plain
 * JSON, so every 90 s poll used to hand out a brand-new Map (and new entries) even when
 * nothing had changed, re-rendering every room and rebuilding the map's markers. This
 * keeps each unchanged room's entry, and the whole Map when no room changed.
 */
export const shareAvailability = (prev: unknown, next: unknown): unknown => {
  if (!(prev instanceof Map) || !(next instanceof Map)) return next;
  const previous = prev as AvailabilityMap;
  let changed = previous.size !== next.size;
  const shared: AvailabilityMap = new Map();
  (next as AvailabilityMap).forEach((entry, uuid) => {
    const old = previous.get(uuid);
    // Same producer, same key order, so equal entries stringify identically.
    const same = old !== undefined && JSON.stringify(old) === JSON.stringify(entry);
    shared.set(uuid, same ? old : entry);
    if (!same) changed = true;
  });
  return changed ? shared : previous;
};

const availabilityQuery = {
  queryKey: ['room-availability'],
  queryFn: fetchRoomAvailability,
  refetchInterval: REFETCH_INTERVAL_MS,
  structuralSharing: shareAvailability,
};

export const useRoomAvailabilityMap = () => useQuery(availabilityQuery).data;

/** One room's availability. Selected, so a poll re-renders only the rooms whose entry changed. */
export const useRoomAvailability = (roomUuid: string): RoomAvailability | null => {
  const select = useCallback((map: AvailabilityMap) => map.get(roomUuid) ?? null, [roomUuid]);
  return useQuery({ ...availabilityQuery, select }).data ?? null;
};

export const useRoomDaySlots = (room: Room, date: Date): TimeSlot[] | null => {
  const availability = useRoomAvailability(room.uuid);
  const isClassroom = room.categoryIds?.includes('classroom') ?? false;
  const isToday = isSameLocalDay(date, new Date());

  const { data: classroomDay } = useQuery({
    queryKey: ['classroom-day-slots', toDateKey(date)],
    queryFn: () => fetchClassroomDaySlots(date),
    enabled: isClassroom && !isToday,
    staleTime: CLASSROOM_DAY_STALE_MS,
  });

  if (isToday) return availability?.slots ?? null;
  if (!isClassroom) {
    const slots = availability?.slots;
    if (!slots?.some((s) => new Date(s.end).getTime() > date.getTime())) return null;
    return slots;
  }
  return classroomDay?.get(room.uuid) ?? null;
};
