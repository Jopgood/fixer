import { memo } from "react";

import { FolderThumb } from "@/components/sources/folder-thumb";
import type { FolderPhoto } from "@/lib/api/sources";
import { fileName, wasDeleted } from "@/lib/folder-photos";
import { cn } from "@/lib/utils";

type FolderPhotoTileProps = {
  photo: FolderPhoto;
  /** The folder it's in. */
  folder: string;
  chosen: boolean;
  onToggle: (photo: FolderPhoto) => void;
  /** Which stand out: the ones chosen, ringed, or the ones left, dimmed and with a caption saying why. */
  mark: "chosen" | "left";
};

function captionOf(photo: FolderPhoto, chosen: boolean): string {
  if (photo.status === "inVault") return "In vault";
  if (wasDeleted(photo) && !chosen) return "Deleted before";
  return fileName(photo.path).replace(/\.[^.]+$/, "");
}

/** A photo in a folder, to choose or leave. */
export const FolderPhotoTile = memo(function FolderPhotoTile({
  photo,
  folder,
  chosen,
  onToggle,
  mark,
}: FolderPhotoTileProps) {
  const held = photo.status === "inVault";

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={chosen}
      aria-label={fileName(photo.path)}
      title={photo.path}
      disabled={held}
      onClick={() => onToggle(photo)}
      className="group/tile min-w-0 text-left outline-none"
    >
      <span
        className={cn(
          "block aspect-[3/2] overflow-hidden rounded bg-muted outline-offset-2 outline-primary group-focus-visible/tile:ring-[3px] group-focus-visible/tile:ring-ring/50",
          mark === "chosen" && chosen && "outline-2",
          mark === "left" && !chosen && !held && "opacity-50 group-hover/tile:opacity-75",
          held && "opacity-35",
        )}
      >
        <FolderThumb path={`${folder}/${photo.path}`} />
      </span>
      {mark === "left" && (
        <span className="block h-[19px] truncate pt-[5px] font-mono text-[11px] leading-[14px] text-muted-foreground">
          {captionOf(photo, chosen)}
        </span>
      )}
    </button>
  );
});
