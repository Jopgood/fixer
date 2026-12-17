import { useQuery } from "@tanstack/react-query";
import { convertFileSrc } from "@tauri-apps/api/core";

import { previewQueryOptions, type Asset } from "@/lib/api/assets";
import { cn } from "@/lib/utils";

/** One photo, large: the thumbnail at once, then the screen-sized preview when it's ready. */
export function Loupe({ asset, className }: { asset: Asset; className?: string }) {
  const { data: preview } = useQuery(previewQueryOptions(asset.id));
  const path = preview ?? asset.thumb;

  return (
    <div className={cn("flex min-h-0 flex-1 items-center justify-center p-5", className)}>
      {path && (
        <img
          src={convertFileSrc(path)}
          alt={asset.title || asset.originalFilename}
          draggable={false}
          className="size-full object-contain"
        />
      )}
    </div>
  );
}
