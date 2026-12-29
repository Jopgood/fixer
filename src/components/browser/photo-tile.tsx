import { HeartIcon } from "lucide-react";
import { memo, type MouseEvent } from "react";

import { OriginalMark } from "@/components/browser/original-mark";
import type { Asset } from "@/lib/api/assets";
import { photoMenuTarget } from "@/lib/context-menu";
import { displayName } from "@/lib/format";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { useActivity } from "@/stores/activity-store";
import { useIsSelected } from "@/stores/selection-store";

type PhotoTileProps = {
  asset: Asset;
  /** In place of its name. */
  caption?: string;
  onSelect: (id: number, event: MouseEvent) => void;
  onOpen?: (id: number) => void;
};

/** One thumbnail in the grid, with its name, stars and heart underneath. */
export const PhotoTile = memo(function PhotoTile({ asset, caption, onSelect, onOpen }: PhotoTileProps) {
  const selected = useIsSelected(asset.id);
  const arriving = useActivity((s) => s.arrivingIds.has(asset.id));

  return (
    <div
      {...photoMenuTarget(asset.id)}
      className="min-w-0"
      onClick={(e) => onSelect(asset.id, e)}
      onDoubleClick={() => onOpen?.(asset.id)}
    >
      <div
        className={cn(
          "relative aspect-[3/2] overflow-hidden rounded bg-muted",
          selected && "outline-2 outline-offset-2 outline-primary",
          // An AI answer arriving: a box sweeps open over the photo.
          arriving &&
            "after:pointer-events-none after:absolute after:animate-sweep after:rounded-sm after:border after:border-primary",
        )}
      >
        {asset.thumb && (
          <img
            src={fileSrc(asset.thumb)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="block size-full object-cover"
          />
        )}
        {asset.link && <OriginalMark asset={asset} />}
      </div>
      <div
        title={asset.title ? `${asset.title} (${asset.originalFilename})` : asset.originalFilename}
        className="flex h-[19px] items-center justify-between gap-1.5 pt-[5px] font-mono text-[11px] text-muted-foreground"
      >
        <span className="truncate">{caption ?? displayName(asset)}</span>
        {asset.rating > 0 && <span className="text-primary">{"★".repeat(asset.rating)}</span>}
        {asset.favorite && (
          <HeartIcon aria-label="Favourite" className="size-[11px] flex-none text-primary" />
        )}
      </div>
    </div>
  );
});
