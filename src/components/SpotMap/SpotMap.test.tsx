import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { makeBuilding, makeRoom } from '@/test/fixtures';
import type { Building } from '@/supabase/schema';
import SpotMap from './SpotMap';

// A stand-in for mapbox-gl: markers attach their element to the document so tests can
// find them, and every construction is recorded so a test can tell reuse from rebuild.
const mapbox = vi.hoisted(() => {
  class FakeMarker {
    removed = false;
    el: HTMLElement;
    constructor(opts: HTMLElement | { element: HTMLElement }) {
      this.el = opts instanceof HTMLElement ? opts : opts.element;
      created.push(this);
    }
    setLngLat() {
      return this;
    }
    addTo() {
      document.body.appendChild(this.el);
      return this;
    }
    getElement() {
      return this.el;
    }
    remove() {
      this.removed = true;
      this.el.remove();
      return this;
    }
  }
  class FakeMap {
    constructor(opts: unknown) {
      mapOptions.push(opts);
    }
    on() {}
    off() {}
    remove() {}
    fitBounds() {}
    setMaxBounds() {}
    flyTo() {}
    getZoom() {
      return 15;
    }
    getMaxBounds() {
      return null;
    }
    getContainer() {
      return document.createElement('div');
    }
  }
  class LngLatBounds {
    extend() {
      return this;
    }
    getWest() {
      return 0;
    }
    getSouth() {
      return 0;
    }
    getEast() {
      return 0;
    }
    getNorth() {
      return 0;
    }
  }
  const created: FakeMarker[] = [];
  const mapOptions: unknown[] = [];
  return { created, mapOptions, module: { Map: FakeMap, Marker: FakeMarker, LngLatBounds, accessToken: '' } };
});
vi.mock('mapbox-gl', () => ({ default: mapbox.module }));

const ALPHA = makeBuilding({ uuid: 'a', code: 'ALPH', rooms: [makeRoom({ uuid: 'a1' }), makeRoom({ uuid: 'a2' })] });
const BETA = makeBuilding({ uuid: 'b', code: 'BETA', rooms: [makeRoom({ uuid: 'b1' })] });

// Stable like the real ones (a useState setter, a useCallback): a fresh setMapLoaded
// would rebuild the whole map, which is not what these tests are about.
const noop = () => {};

const props = (buildings: Building[], overrides: Partial<Parameters<typeof SpotMap>[0]> = {}) => ({
  buildings,
  onBuildingSelect: () => {},
  isMenuOpened: false,
  mapLoaded: true,
  setMapLoaded: noop,
  isMobile: false,
  userPosition: null,
  onUserOutOfBounds: noop,
  ...overrides,
});

const markerFor = (code: string) =>
  screen.getAllByTestId('building-marker').find((el) => el.textContent?.startsWith(code))!;

describe('SpotMap markers', () => {
  it('keeps its markers when the parent re-renders with a new select handler', () => {
    mapbox.created.length = 0;
    const { rerender } = render(<SpotMap {...props([ALPHA, BETA])} />);
    expect(mapbox.created).toHaveLength(2);

    rerender(<SpotMap {...props([ALPHA, BETA], { onBuildingSelect: () => {} })} />);

    expect(mapbox.created).toHaveLength(2);
  });

  it('marks the selected building without rebuilding any marker', () => {
    mapbox.created.length = 0;
    const { rerender } = render(<SpotMap {...props([ALPHA, BETA])} />);

    rerender(<SpotMap {...props([ALPHA, BETA], { selectedBuilding: ALPHA })} />);

    expect(mapbox.created).toHaveLength(2);
    expect(markerFor('ALPH')).toHaveClass('is-selected');
    expect(markerFor('BETA')).not.toHaveClass('is-selected');
  });

  it('drops filtered-out buildings and refreshes the count on those that stay', () => {
    mapbox.created.length = 0;
    const { rerender } = render(<SpotMap {...props([ALPHA, BETA])} />);
    const narrowed = { ...ALPHA, rooms: [ALPHA.rooms[0]] };

    rerender(<SpotMap {...props([narrowed])} />);

    expect(mapbox.created).toHaveLength(2); // nothing new built
    expect(screen.getAllByTestId('building-marker')).toHaveLength(1);
    expect(markerFor('ALPH')).toHaveTextContent(/^ALPH1/);
  });

  it('selects the current version of a building with the current handler', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<SpotMap {...props([ALPHA], { onBuildingSelect: first })} />);
    const narrowed = { ...ALPHA, rooms: [ALPHA.rooms[0]] };

    rerender(<SpotMap {...props([narrowed], { onBuildingSelect: latest })} />);
    markerFor('ALPH').click();

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith(narrowed);
  });
});

describe('SpotMap basemap', () => {
  it('skips the 3D landmarks and trees, which cost the most per frame, but keeps 3D buildings', () => {
    mapbox.mapOptions.length = 0;
    render(<SpotMap {...props([ALPHA])} />);

    const { config } = mapbox.mapOptions[0] as { config: Record<string, Record<string, unknown>> };
    expect(config.basemap).toMatchObject({ show3dLandmarks: false, show3dTrees: false });
    expect(config.basemap.show3dBuildings).not.toBe(false);
  });
});
