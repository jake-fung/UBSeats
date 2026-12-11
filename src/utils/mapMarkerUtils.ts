import { Building } from '@/supabase/schema';

/**
 * Builds a building marker's element. SpotMap keeps the element for the marker's lifetime
 * and refreshes it through updateBuildingMarkerElement; selection is the `is-selected` class.
 */
export function createBuildingMarkerElement(building: Building): HTMLDivElement {
  const wrapper = document.createElement('div');
  // `marker-wrapper` / `is-selected` are hooks for the label visibility rules in index.css.
  wrapper.className = 'marker-wrapper flex flex-col items-center cursor-pointer z-5';
  wrapper.dataset.testid = 'building-marker';

  const pill = document.createElement('div');
  pill.className =
    'relative text-black font-bold bg-white/90 py-0.5 px-2 rounded-md shadow-lg border-2 border-primary pr-6';

  const countBadge = document.createElement('div');
  countBadge.className =
    'absolute top-0 right-0 text-xs font-medium text-white bg-primary rounded-r-sm w-5 h-full flex items-center justify-center';
  countBadge.dataset.markerCount = '';

  pill.append(document.createTextNode(''), countBadge); // the text node holds the code
  wrapper.appendChild(pill);

  const label = document.createElement('div');
  label.className =
    'marker-label absolute left-1/2 top-full -translate-x-1/2 mt-1 text-base font-medium text-white whitespace-nowrap pointer-events-none';
  wrapper.appendChild(label);

  updateBuildingMarkerElement(wrapper, building);
  return wrapper;
}

/** Refreshes a marker element in place, e.g. when a filter narrows the building's room count. */
export function updateBuildingMarkerElement(wrapper: HTMLElement, building: Building): void {
  const pill = wrapper.firstElementChild!;
  pill.firstChild!.textContent = building.code;
  const venueRoomsCount = building.venues.reduce((n, v) => n + v.rooms.length, 0);
  pill.querySelector('[data-marker-count]')!.textContent = (building.rooms.length + venueRoomsCount).toString();
  wrapper.querySelector('.marker-label')!.textContent = building.name;
}

const EARTH_CIRCUMFERENCE_M = 40075016.686;
const TILE_SIZE_PX = 512;

/** Converts a ground distance to screen pixels at a latitude and zoom (Web Mercator). */
export function accuracyRadiusPx(accuracyM: number, lat: number, zoom: number): number {
  const metresPerPixel = (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180)) / (TILE_SIZE_PX * 2 ** zoom);
  return accuracyM / metresPerPixel;
}

export function createUserLocationMarkerElement(): { element: HTMLDivElement; ring: HTMLDivElement } {
  const element = document.createElement('div');
  element.className = 'relative pointer-events-none';

  // Sized in px by SpotMap from the fix's accuracy; `user-location-*` hooks live in index.css.
  const ring = document.createElement('div');
  ring.className =
    'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 border border-primary/40';

  const dot = document.createElement('div');
  dot.className = 'user-location-dot relative h-4 w-4 rounded-full border-2 border-white bg-primary shadow-md';

  element.append(ring, dot);
  return { element, ring };
}
