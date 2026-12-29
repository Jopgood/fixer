import { CheckIcon, Maximize2Icon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { memo, type MouseEvent } from "react";

import { OriginalMark } from "@/components/browser/original-mark";
import { Button } from "@/components/ui/button";
import { previewQueryOptions, type Asset, type ReviewDecision } from "@/lib/api/assets";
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
  /** Shown big enough to need more than the thumbnail. */
  large?: boolean;
  sharpest?: boolean;
};

/** A photo to tick, with what was decided about it underneath. */
export const ReviewTile = memo(function ReviewTile({
  photo,
  decision,
  onTick,
  onOpen,
  large = false,
  sharpest = false,
}: ReviewTileProps) {
  const ticked = useIsTicked(photo.id);
  const { data: preview } = useQuery({ ...previewQueryOptions(photo.id), enabled: large });
  // A preview already cached comes back even when it isn't asked for.
  const picture = (large && preview) || photo.thumb;
  const label = sharpest ? "Sharpest" : DECISION_LABELS[decision];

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
            "relative block aspect-[3/2] overflow-hidden rounded bg-muted outline-offset-2 outline-primary group-focus-visible/tick:ring-[3px] group-focus-visible/tick:ring-ring/50",
            ticked && "outline-2",
          )}
        >
          {picture && (
            <img
              src={fileSrc(picture)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              className={cn("block size-full object-cover", decision === "removed" && "opacity-35")}
            />
          )}
          {photo.link && <OriginalMark asset={photo} />}
        </span>
        <span className="flex h-[19px] items-center justify-between gap-1.5 pt-[5px] text-[11px] text-muted-foreground">
          <span title={photo.originalFilename} className="truncate font-mono">
            {displayName(photo)}
          </span>
          <span className={cn("flex-none", sharpest && "text-primary")}>{label}</span>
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
