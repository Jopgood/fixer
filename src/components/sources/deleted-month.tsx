import { FolderPhotoTile } from "@/components/sources/folder-photo-tile";
import { ThumbRows } from "@/components/sources/thumb-rows";
import { Button } from "@/components/ui/button";
import type { FolderPhoto } from "@/lib/api/sources";
import type { PhotoGroup } from "@/lib/folder-photos";
import { pluralize } from "@/lib/format";

function whereabouts(photos: FolderPhoto[]): string {
  const recent = photos.filter((photo) => photo.status === "recentlyDeleted").length;
  const count = pluralize(photos.length, "photo");
  if (!recent) return `${count}, deleted for good`;
  if (recent === photos.length) return `${count}, in Recently Deleted`;
  return `${count}, ${recent.toLocaleString()} in Recently Deleted`;
}

/** A month's photos that are in the folder but were deleted here. */
export function DeletedMonth({
  month: { title, photos },
  folder,
  selected,
  columns,
  onToggle,
  onSelect,
}: {
  month: PhotoGroup;
  folder: string;
  selected: ReadonlySet<string>;
  columns: number;
  onToggle: (photo: FolderPhoto) => void;
  onSelect: (photos: FolderPhoto[], selected: boolean) => void;
}) {
  const count = photos.filter((photo) => selected.has(photo.path)).length;
  const every = count === photos.length;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex h-7 items-center gap-2.5">
        <h2 className="font-semibold">{title}</h2>
        <span className="mr-auto text-muted-foreground">{whereabouts(photos)}</span>
        {count > 0 && <span className="text-primary">{count.toLocaleString()} selected</span>}
        <Button variant="outline" size="sm" onClick={() => onSelect(photos, !every)}>
          {every ? "Select none" : `Select all ${photos.length.toLocaleString()}`}
        </Button>
      </div>
      <ThumbRows items={photos} columns={columns} rows={1}>
        {(photo) => (
          <FolderPhotoTile
            key={photo.path}
            photo={photo}
            folder={folder}
            chosen={selected.has(photo.path)}
            onToggle={onToggle}
            mark="chosen"
          />
        )}
      </ThumbRows>
    </section>
  );
}
