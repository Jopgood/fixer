import { FolderPhotoTile } from "@/components/sources/folder-photo-tile";
import { ThumbRows } from "@/components/sources/thumb-rows";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { FolderPhoto } from "@/lib/api/sources";
import { isChosen, type PhotoGroup } from "@/lib/folder-photos";
import { pluralize } from "@/lib/format";

/** A day's photos in a folder, to take or leave together or one by one. */
export function PhotoDay({
  day,
  folder,
  changed,
  columns,
  rows = 2,
  onToggle,
  onChoose,
}: {
  day: PhotoGroup;
  folder: string;
  changed: ReadonlySet<string>;
  columns: number;
  /** How many show before the rest are behind a tile. */
  rows?: number;
  onToggle: (photo: FolderPhoto) => void;
  onChoose: (photos: FolderPhoto[], chosen: boolean) => void;
}) {
  const { photos } = day;
  const fresh = photos.filter((photo) => photo.status === "new");
  const freshChosen = fresh.filter((photo) => isChosen(photo, changed)).length;
  const chosen = photos.filter((photo) => isChosen(photo, changed)).length;
  const every = fresh.length > 0 && freshChosen === fresh.length;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <Label className="font-semibold">
          <Checkbox
            checked={every || (freshChosen > 0 && "indeterminate")}
            disabled={!fresh.length}
            onCheckedChange={() => onChoose(fresh, !every)}
          />
          {day.title}
        </Label>
        <span className="text-muted-foreground">
          {chosen === photos.length
            ? pluralize(chosen, "photo")
            : `${chosen.toLocaleString()} of ${pluralize(photos.length, "photo")}`}
        </span>
      </div>
      <ThumbRows items={photos} columns={columns} rows={rows}>
        {(photo) => (
          <FolderPhotoTile
            key={photo.path}
            photo={photo}
            folder={folder}
            chosen={isChosen(photo, changed)}
            onToggle={onToggle}
            mark="left"
          />
        )}
      </ThumbRows>
    </section>
  );
}
