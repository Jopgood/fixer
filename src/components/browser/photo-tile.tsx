import { convertFileSrc } from "@tauri-apps/api/core";
import { HeartIcon } from "lucide-react";
import { memo, type MouseEvent } from "react";

import type { Asset } from "@/lib/api/assets";
import { cn } from "@/lib/utils";
import { useActivity } from "@/stores/activity-store";
import { useIsSelected } from "@/stores/selection-store";

type PhotoTileProps = {
  asset: Asset;
  /** In a roll, label tiles by frame number rather than name. */
  frameNumbers: boolean;
  onSelect: (id: number, event: MouseEvent) => void;
  onOpen: (id: number) => void;
};

/** One thumbnail in the grid, with its name, stars and heart underneath. */
export const PhotoTile = memo(function PhotoTile({ asset, frameNumbers, onSelect, onOpen }: PhotoTileProps) {
  const selected = useIsSelected(asset.id);
  const arriving = useActivity((s) => s.arrivingIds.has(asset.id));
  const name = asset.title || asset.originalFilename;

  return (
    <div className="min-w-0" onClick={(e) => onSelect(asset.id, e)} onDoubleClick={() => onOpen(asset.id)}>
      <div
        className={cn(
          "relative aspect-[3/2] overflow-hidden rounded bg-muted",
          selected && "outline-2 outline-offset-2 outline-primary",
          // An AI answer arriving: a box sweeps open over the frame.
          arriving &&
            "after:pointer-events-none after:absolute after:rounded-sm after:border after:border-primary after:animate-sweep",
        )}
      >
        {asset.thumb && (
          <img
            src={convertFileSrc(asset.thumb)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="block size-full object-cover"
          />
        )}
      </div>
      <div
        title={asset.title ? `${asset.title} (${asset.originalFilename})` : asset.originalFilename}
        className="flex h-[19px] items-center justify-between gap-1.5 pt-[5px] font-mono text-[11px] text-muted-foreground"
      >
        <span className="truncate">
          {frameNumbers ? String(asset.frameNo ?? "–").padStart(2, "0") : name}
        </span>
        {asset.rating > 0 && <span className="text-primary">{"★".repeat(asset.rating)}</span>}
        {asset.favorite && <HeartIcon aria-label="Favourite" className="size-[11px] flex-none text-primary" />}
      </div>
    </div>
  );
});
