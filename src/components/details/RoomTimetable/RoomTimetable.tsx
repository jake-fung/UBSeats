import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BlockStatus, TimeSlot, computeDayBlocks, formatClockTime, summarizeDayBlocks } from '@/utils/hoursUtils';
import { isSameLocalDay } from '@/utils/dateUtils';
import { cn } from '@/utils/cnUtils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/useIsMobile';

export interface RoomTimetableProps {
  slots?: TimeSlot[];
  date: Date;
}

// Available vs booked differ in lightness and pattern (hatching), not hue alone; closed is hollow.
const STATUS_CLASSES: Record<BlockStatus, string> = {
  available: 'bg-slot-available',
  unavailable: 'slot-booked',
  closed: 'border border-slot-closed bg-transparent',
};

const STATUS_LABELS: Record<BlockStatus, string> = {
  available: 'Available',
  unavailable: 'Unavailable',
  closed: 'Closed',
};

export const RoomTimetable = ({ slots, date }: RoomTimetableProps) => {
  // The block under the shared tooltip: its start (ms) and its x offset in the strip. Kept
  // after closing so the content can play its exit animation; `open` says whether it shows.
  const [active, setActive] = useState<{ key: number; left: number } | null>(null);
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();

  const now = useMemo(() => new Date(), [date]);
  const isToday = isSameLocalDay(date, now);
  const blocks = useMemo(() => computeDayBlocks(slots, date), [slots, date]);
  const visibleBlocks = useMemo(() => {
    const filtered = isToday ? blocks.filter((block) => block.end > now) : blocks;
    if (filtered.every((block) => block.status === 'closed')) {
      return [];
    }
    return filtered;
  }, [blocks, now, isToday]);
  const summary = useMemo(() => summarizeDayBlocks(visibleBlocks), [visibleBlocks]);
  const firstOpenIndex = isToday ? 0 : visibleBlocks.findIndex((block) => block.status !== 'closed');
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstOpenRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = scrollRef.current;
    const block = firstOpenRef.current;
    if (container && block) container.scrollLeft = block.offsetLeft;
  }, [date, firstOpenIndex]);

  if (visibleBlocks.length === 0) {
    return isToday ? null : <p className="px-1 pt-1 text-xs text-gray-500">Closed all day</p>;
  }

  // A stale key (blocks recomputed under an open tooltip) simply finds nothing and stays shut.
  const activeIndex = active ? visibleBlocks.findIndex((block) => block.start.getTime() === active.key) : -1;
  const activeBlock = activeIndex === -1 ? null : visibleBlocks[activeIndex];

  /** The block element under an event, found by delegation from the strip. */
  const blockAt = (target: EventTarget) => (target as Element).closest<HTMLElement>('[data-timetable-block]');
  const activate = (el: HTMLElement) => {
    setActive({ key: visibleBlocks[Number(el.dataset.index)].start.getTime(), left: el.offsetLeft });
    setOpen(true);
  };
  const close = () => setOpen(false);

  return (
    <div ref={scrollRef} className="no-scrollbar w-full overflow-x-scroll p-1">
      {summary && <p className="sr-only">{summary}</p>}
      <div className="relative" aria-hidden="true">
        {/*
          One tooltip per strip, not per block: a Radix Tooltip per 15-minute block meant 96 per
          room and thousands per building, all mounted when the panel opened. The trigger is an
          invisible anchor parked over whichever block is active; hover and tap are delegated.
        */}
        <Tooltip
          open={open && activeBlock !== null}
          onOpenChange={(next) => {
            if (!next) close(); // Escape, scroll; opening is driven by the strip alone
          }}
        >
          <TooltipTrigger asChild>
            <div
              className="pointer-events-none absolute top-0 h-6 w-3"
              style={{ left: active?.left ?? 0 }}
              tabIndex={-1}
            />
          </TooltipTrigger>
          {activeBlock && (
            <TooltipContent
              className={cn(activeBlock.title && 'max-w-56 rounded-2xl px-3 py-1.5 text-center')}
              onPointerDownOutside={(e) => {
                const target = (e.detail.originalEvent.target as Element | null) ?? null;
                // On a block the strip's own click decides; without preventDefault Radix would
                // dismiss here first and that click would reopen it instead of toggling it shut.
                if (target?.closest('[data-timetable-block]')) e.preventDefault();
              }}
            >
              <div>{`${formatClockTime(activeBlock.start)}–${formatClockTime(activeBlock.end)} · ${STATUS_LABELS[activeBlock.status]}`}</div>
              {activeBlock.title && <div className="text-muted-foreground">{activeBlock.title}</div>}
            </TooltipContent>
          )}
        </Tooltip>
        <div
          className="flex gap-px"
          onPointerOver={(e) => {
            if (isMobile) return;
            const el = blockAt(e.target);
            if (el) activate(el);
          }}
          onPointerLeave={() => {
            if (!isMobile) close();
          }}
          onClick={(e) => {
            if (!isMobile) return;
            const el = blockAt(e.target);
            if (!el) return;
            e.stopPropagation();
            if (open && Number(el.dataset.index) === activeIndex) close();
            else activate(el);
          }}
        >
          {visibleBlocks.map((block, i) => (
            <div
              key={block.start.toISOString()}
              ref={i === firstOpenIndex ? firstOpenRef : undefined}
              data-timetable-block=""
              data-index={i}
              className={cn('h-6 w-3 shrink-0 rounded-[2px]', STATUS_CLASSES[block.status])}
            />
          ))}
        </div>
        <div className="flex gap-px">
          {visibleBlocks.map((block) => (
            <div
              key={`label-${block.start.toISOString()}`}
              className="w-3 shrink-0 text-[9px] leading-tight whitespace-nowrap text-gray-500"
            >
              {block.start.getMinutes() === 0 ? formatClockTime(block.start) : ''}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
