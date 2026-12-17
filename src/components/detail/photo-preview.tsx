import { convertFileSrc } from "@tauri-apps/api/core";

import type { Asset } from "@/lib/api/assets";

/** The selected photo at the top of the panel. */
export function PhotoPreview({ asset }: { asset: Asset }) {
  return (
    <div className="aspect-[3/2] flex-none overflow-hidden rounded-md bg-muted">
      {asset.thumb && (
        <img src={convertFileSrc(asset.thumb)} alt="" draggable={false} className="block size-full object-contain" />
      )}
    </div>
  );
}
