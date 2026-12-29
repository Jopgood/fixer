import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, type ReactNode } from "react";

const FRAME_WIDTH = 92;

/** A row of small frames that scrolls sideways, keeping the one it's `at` in the middle. */
export function Strip({
  count,
  at,
  children,
}: {
  count: number;
  at: number;
  children: (index: number) => ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    horizontal: true,
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => FRAME_WIDTH,
    paddingStart: 20,
    paddingEnd: 20,
    overscan: 6,
  });

  useEffect(() => {
    if (at >= 0) virtualizer.scrollToIndex(at, { align: "center" });
  }, [virtualizer, at]);

  return (
    <div ref={scrollRef} className="flex-none overflow-x-auto py-1">
      <div className="relative h-20" style={{ width: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ key, index, start }) => (
          <div
            key={key}
            className="absolute top-1 left-0"
            style={{ width: FRAME_WIDTH, transform: `translateX(${start}px)` }}
          >
            {children(index)}
          </div>
        ))}
      </div>
    </div>
  );
}
