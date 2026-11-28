import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import * as service from '@/supabase/services/supabaseService';
import { renderWithProviders } from '@/test/render';
import { setNow, WED_10AM } from '@/test/clock';
import { makeIcics } from '@/test/fixtures';
import { BottomSheet } from './BottomSheet';

// Counts renders of the sheet's content (the whole room list), so a drag test can prove
// the finger moving does not re-render it on every pointermove.
const contentRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/components/details/BuildingDetailContent', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/components/details/BuildingDetailContent')>();
  return {
    BuildingDetailContent: (props: ComponentProps<typeof mod.BuildingDetailContent>) => {
      contentRenders.count++;
      return mod.BuildingDetailContent(props);
    },
  };
});

const renderOpenSheet = () => {
  setNow(WED_10AM);
  vi.mocked(service.fetchRoomAvailability).mockResolvedValue(new Map());
  const result = renderWithProviders(<BottomSheet building={makeIcics()} isOpen onClose={() => {}} />);
  const sheet = result.container.querySelector('section')!;
  return { ...result, sheet, handle: sheet.firstElementChild! };
};

describe('BottomSheet', () => {
  it('shows the building while open', () => {
    renderOpenSheet();
    expect(screen.getByRole('heading', { level: 2, name: 'ICICS' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spaces (1)' })).toBeInTheDocument();
  });

  it('follows the finger without re-rendering its content on every move', async () => {
    const { sheet, handle } = renderOpenSheet();
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    contentRenders.count = 0;

    for (let y = 490; y >= 300; y -= 10) fireEvent.pointerMove(handle, { clientY: y, pointerId: 1 });

    expect(contentRenders.count).toBe(0);
    // jsdom's viewport is 768px: the half detent (384px) pulled up 200px.
    await waitFor(() => expect(sheet.style.height).toBe('584px'));
  });

  it('snaps to full and hands the height back to its class on release', async () => {
    const { sheet, handle } = renderOpenSheet();
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 300, pointerId: 1 });
    await waitFor(() => expect(sheet.style.height).toBe('584px'));

    fireEvent.pointerUp(handle, { clientY: 300, pointerId: 1 });

    expect(sheet.style.height).toBe('');
    expect(sheet).toHaveClass('h-[97vh]');
  });

  // Tailwind v4's translate-y-* utilities set the CSS `translate` property, not `transform`,
  // so a transition list naming only `transform` makes the sheet pop open instead of sliding.
  it('transitions the translate property its open/closed classes set', () => {
    const { sheet } = renderOpenSheet();
    expect(sheet).toHaveClass('translate-y-0');
    expect(sheet.className).toMatch(/transition-\[[^\]]*\btranslate\b[^\]]*\]/);
  });

  it('pulls toward dismissal on the same translate property, so release animates back', async () => {
    const { sheet, handle } = renderOpenSheet();
    fireEvent.pointerDown(handle, { clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 400, pointerId: 1 });
    await waitFor(() => expect(sheet.style.getPropertyValue('translate')).toBe('0px 100px'));
    expect(sheet.style.transform).toBe('');

    fireEvent.pointerUp(handle, { clientY: 400, pointerId: 1 });

    expect(sheet.style.getPropertyValue('translate')).toBe('');
  });
});
