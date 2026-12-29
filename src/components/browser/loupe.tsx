import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { NoPreview } from "@/components/browser/no-preview";
import { fullPreviewQueryOptions, previewQueryOptions, type Asset } from "@/lib/api/assets";
import { displayName } from "@/lib/format";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { actualScale, fitFrame, isZoomed, needsLargerImage, zoomTransform } from "@/lib/zoom";
import { uiStore, useUi } from "@/stores/ui-store";

import { useElementSize } from "@/hooks/use-element-size";
import { usePinchZoom } from "@/hooks/use-pinch-zoom";

/**
 * One photo, large: the thumbnail at once, then the screen-sized preview when
 * it's ready, then a full-size copy once zoomed in past what the preview holds.
 * Zoom starts at fit for each photo, so give each photo its own `key`.
 */
export function Loupe({ asset, className }: { asset: Asset; className?: string }) {
  const view = useRef<HTMLDivElement>(null);
  const viewSize = useElementSize(view);
  const [loaded, setLoaded] = useState<{ src: string; width: number; height: number } | null>(null);
  const [wantFull, setWantFull] = useState(false);
  const zoom = useUi((s) => s.zoom);

  const { data: preview } = useQuery(previewQueryOptions(asset.id));
  const { data: full } = useQuery({ ...fullPreviewQueryOptions(asset.id), enabled: wantFull });
  const path = full ?? preview ?? asset.thumb;
  const src = path ? fileSrc(path) : null;

  const frame =
    viewSize && loaded ? fitFrame(viewSize.width, viewSize.height, loaded.width, loaded.height) : null;
  const originalEdge = asset.width && asset.height ? Math.max(asset.width, asset.height) : null;
  const actual = frame && originalEdge ? actualScale(originalEdge, frame, devicePixelRatio) : null;
  // Judged on the preview only: the thumbnail is always too small, and is only there until it loads.
  const needFull =
    frame !== null &&
    loaded !== null &&
    originalEdge !== null &&
    preview !== undefined &&
    loaded.src === fileSrc(preview) &&
    needsLargerImage(zoom, frame, devicePixelRatio, Math.max(loaded.width, loaded.height), originalEdge);

  useEffect(() => {
    if (needFull) setWantFull(true);
  }, [needFull]);
  useEffect(() => {
    uiStore.actions.resetZoom();
  }, [asset.id]);
  usePinchZoom(view, frame, actual);

  return (
    <div className={cn("flex min-h-0 flex-1 p-5", className)}>
      <div
        ref={view}
        className={cn(
          "relative size-full touch-none overflow-hidden select-none",
          isZoomed(zoom) && "cursor-grab active:cursor-grabbing",
        )}
      >
        {!src && asset.link && <NoPreview asset={asset} />}
        {src && (
          <img
            src={src}
            alt={displayName(asset)}
            draggable={false}
            onLoad={(event) =>
              setLoaded({
                src,
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            style={frame ? { transform: zoomTransform(zoom, frame) } : undefined}
            className="size-full object-contain"
          />
        )}
      </div>
    </div>
  );
}
