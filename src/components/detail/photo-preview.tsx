
import type { Asset } from "@/lib/api/assets";
import { fileSrc } from "@/lib/tauri";

export function PhotoPreview({ asset }: { asset: Asset }) {
  return (
    <div className="aspect-[3/2] flex-none overflow-hidden rounded-md bg-muted">
      {asset.thumb && (
        <img src={fileSrc(asset.thumb)} alt="" draggable={false} className="block size-full object-contain" />
      )}
    </div>
  );
}
