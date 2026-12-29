import { useRef } from "react";

import { ReviewTile } from "@/components/review/review-tile";
import { useReview } from "@/hooks/use-review";
import { useReviewTiles } from "@/hooks/use-review-tiles";
import { useTileFocus } from "@/hooks/use-tile-focus";
import type { Asset } from "@/lib/api/assets";

/** So one or two in a wide window still fit its height. */
const MAX_TILE_WIDTH = 560;

/** The fewer there are, the bigger, to tell them apart by. Three fit side by side in a small window. */
const tileWidth = (count: number) => (count > 6 ? "190px" : count > 4 ? "250px" : "min(100%, 290px)");

/** The photos to choose between. */
export function SimilarGroup({ photos, sharpest }: { photos: Asset[]; sharpest: Asset | undefined }) {
  const { latestDecision } = useReview();
  const scrollRef = useRef<HTMLDivElement>(null);
  useTileFocus(scrollRef, photos);
  const { tick, open } = useReviewTiles(photos);

  return (
    <div
      ref={scrollRef}
      role="group"
      aria-label="Photos"
      className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4"
    >
      <div
        className="grid gap-4"
        style={{
          maxWidth: photos.length * MAX_TILE_WIDTH,
          gridTemplateColumns: `repeat(auto-fit, minmax(${tileWidth(photos.length)}, 1fr))`,
        }}
      >
        {photos.map((photo) => (
          <ReviewTile
            key={photo.id}
            photo={photo}
            decision={latestDecision(photo)}
            onTick={tick}
            onOpen={open}
            large={photos.length <= 6}
            sharpest={photo === sharpest}
          />
        ))}
      </div>
    </div>
  );
}
