import { CheckIcon, Maximize2Icon } from "lucide-react";
import { memo, type MouseEvent } from "react";

import { Button } from "@/components/ui/button";
import type { Asset, ReviewDecision } from "@/lib/api/assets";
import { displayName } from "@/lib/format";
import { DECISION_LABELS } from "@/lib/review";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { useIsTicked } from "@/stores/selection-store";

type ReviewTileProps = {
  photo: Asset;
  decision: ReviewDecision;
  onTick: (id: number, ticked: boolean, event: MouseEvent) => void;
  onOpen: (id: number) => void;
};

/** A photo to tick, with what was decided about it underneath. */
export const ReviewTile = memo(function ReviewTile({ photo, decision, onTick, onOpen }: ReviewTileProps) {
  const ticked = useIsTicked(photo.id);
  const label = DECISION_LABELS[decision];

  return (
    <div className="group/tile relative min-w-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={ticked}
        aria-label={[displayName(photo), label].filter(Boolean).join(", ")}
        data-tile={photo.id}
        onClick={(event) => {
          // WebKit leaves a clicked button unfocused, and the arrow keys carry on from the focus.
          event.currentTarget.focus();
          onTick(photo.id, !ticked, event);
        }}
        className="group/tick block w-full text-left outline-none"
      >
        <span
          className={cn(
            "block aspect-[3/2] overflow-hidden rounded bg-muted outline-offset-2 outline-primary group-focus-visible/tick:ring-[3px] group-focus-visible/tick:ring-ring/50",
            ticked && "outline-2",
          )}
        >
          {photo.thumb && (
            <img
              src={fileSrc(photo.thumb)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              className={cn("block size-full object-cover", decision === "removed" && "opacity-35")}
            />
          )}
        </span>
        <span className="flex h-[19px] items-center justify-between gap-1.5 pt-[5px] text-[11px] text-muted-foreground">
          <span title={photo.originalFilename} className="truncate font-mono">
            {displayName(photo)}
          </span>
          <span className="flex-none">{label}</span>
        </span>
        {ticked && (
          <span
            aria-hidden
            className="absolute top-1.5 left-1.5 grid size-4 place-content-center rounded-[4px] bg-primary text-primary-foreground"
          >
            <CheckIcon className="size-3.5" />
          </span>
        )}
      </button>
      <Button
        variant="secondary"
        size="icon-xs"
        aria-label={`Open ${displayName(photo)} one by one`}
        title="Open one by one"
        onClick={() => onOpen(photo.id)}
        className="absolute top-1.5 right-1.5 opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100"
      >
        <Maximize2Icon />
      </Button>
    </div>
  );
});
