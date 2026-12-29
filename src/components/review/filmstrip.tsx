import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";

import type { Asset, ReviewDecision } from "@/lib/api/assets";
import { displayName } from "@/lib/format";
import { decisionOf } from "@/lib/review";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { selectionStore } from "@/stores/selection-store";

const FRAME_WIDTH = 92;

const LABELS: Record<ReviewDecision, string> = {
  kept: "Kept",
  removed: "Removed",
  skipped: "Skipped",
  waiting: "",
};

/** The whole import in a row, with what was decided under each photo. */
export function Filmstrip({ photos, currentId }: { photos: Asset[]; currentId: number }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    horizontal: true,
    count: photos.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => FRAME_WIDTH,
    paddingStart: 20,
    paddingEnd: 20,
    overscan: 6,
  });

  const at = photos.findIndex((photo) => photo.id === currentId);
  useEffect(() => {
    virtualizer.scrollToIndex(at, { align: "center" });
  }, [virtualizer, at]);

  return (
    <div ref={scrollRef} className="flex-none overflow-x-auto py-1">
      <div className="relative h-20" style={{ width: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ index, start }) => {
          const photo = photos[index];
          if (!photo) return null;
          const decision = decisionOf(photo);
          const current = photo.id === currentId;
          return (
            <button
              key={photo.id}
              type="button"
              aria-current={current || undefined}
              aria-label={[displayName(photo), LABELS[decision]].filter(Boolean).join(", ")}
              onClick={() => selectionStore.actions.focus(photo.id)}
              className="group absolute top-1 left-0 flex flex-col items-center gap-1.5 outline-none"
              style={{ width: FRAME_WIDTH, transform: `translateX(${start}px)` }}
            >
              <span
                className={cn(
                  "h-[54px] w-[81px] overflow-hidden rounded bg-muted group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50",
                  current && "outline-2 outline-offset-2 outline-primary",
                )}
              >
                {photo.thumb && (
                  <img
                    src={fileSrc(photo.thumb)}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className={cn("size-full object-cover", decision === "removed" && "opacity-35")}
                  />
                )}
              </span>
              <span aria-hidden className="h-4 text-[11px] text-muted-foreground">
                {LABELS[decision]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
