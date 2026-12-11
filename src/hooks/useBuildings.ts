import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchBuildings, fetchCategories } from '@/supabase/services/supabaseService';
import { Building, Category, CategoryType, Filter, Room } from '@/supabase/schema';
import { filterBuildingsBySearch } from '@/hooks/useSearch';
import { isBuildingOpenNow } from '@/utils/hoursUtils';
import { useFavourites } from '@/hooks/useFavourites';
import { useRoomAvailabilityMap } from '@/hooks/useRoomAvailability';

const AVAILABLE_ROOMS_CATEGORIES: Category = {
  id: 'now_available_rooms',
  name: 'Now Available Rooms',
  icon: 'CheckCircle',
  color: '#16A34A',
};
const OPEN_BUILDINGS_CATEGORIES: Category = {
  id: 'open_buildings',
  name: 'Open Buildings',
  icon: 'Building2',
  color: '#3B82F6',
};

/**
 * Filters that only mean something against the live clock. With another day picked they
 * would filter the map by right now while the panel shows that day, so they step aside.
 */
const NOW_ONLY_CATEGORIES: ReadonlySet<CategoryType> = new Set([
  AVAILABLE_ROOMS_CATEGORIES.id,
  OPEN_BUILDINGS_CATEGORIES.id,
]);

export const isNowOnlyCategory = (id: CategoryType | undefined): boolean => !!id && NOW_ONLY_CATEGORIES.has(id);

export const useCategories = () => {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => [AVAILABLE_ROOMS_CATEGORIES, OPEN_BUILDINGS_CATEGORIES, ...(await fetchCategories())],
  });
};

const filterBuildingsByRoom = (buildings: Building[], keepRoom: (room: Room) => boolean): Building[] =>
  buildings
    .map((building) => ({
      ...building,
      rooms: building.rooms.filter(keepRoom),
      // Drop a venue whose rooms were all filtered out, so filtering by `library`
      // does not leave an empty café card sitting in the list.
      venues: building.venues
        .map((venue) => ({ ...venue, rooms: venue.rooms.filter(keepRoom), totalRooms: venue.rooms.length }))
        .filter((venue) => venue.rooms.length > 0),
    }))
    .filter((building) => building.rooms.length > 0 || building.venues.length > 0);

export const useBuildings = (filters?: Filter, searchQuery?: string) => {
  const { favourites } = useFavourites();
  const availability = useRoomAvailabilityMap();

  const {
    data: buildings = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ['buildings'],
    queryFn: fetchBuildings,
  });

  // Depend on availability/favourites only under the filter that reads them: otherwise each
  // poll or heart tap would hand the map a new (identical) list and churn its markers.
  const category = filters?.category;
  const availabilityFilter = category === 'now_available_rooms' ? availability : undefined;
  const favouritesFilter = category === 'favourites' ? favourites : undefined;

  const filteredBuildings = useMemo(() => {
    // Unfiltered, this is `buildings` itself, so the reference holds until the data changes.
    const result = filterBuildingsBySearch(buildings, searchQuery);

    if (!category) {
      return result;
    }

    switch (category) {
      case 'open_buildings':
        return result.filter((building) => isBuildingOpenNow(building, building.venues));
      case 'now_available_rooms':
        return filterBuildingsByRoom(result, (room) => availabilityFilter?.get(room.uuid)?.isAvailableNow === true);
      case 'favourites':
        return filterBuildingsByRoom(result, (room) => favouritesFilter?.has(room.uuid) === true);
      case 'library':
      case 'cafe':
      case 'quiet':
      case 'bookable':
      case 'classroom':
      case 'workstation': {
        const categoryQuery = category.toLowerCase();
        return filterBuildingsByRoom(result, (room) => room.categoryIds?.includes(categoryQuery) === true);
      }
      default:
        return result;
    }
  }, [buildings, category, searchQuery, favouritesFilter, availabilityFilter]);

  return {
    buildings: filteredBuildings,
    isLoading,
    error,
  };
};
