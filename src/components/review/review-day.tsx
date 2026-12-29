import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { Asset } from "@/lib/api/assets";
import { pluralize } from "@/lib/format";
import { selectionStore, useSelection } from "@/stores/selection-store";

/** A day's heading, which ticks its photos together. */
export function ReviewDay({
  title,
  photos,
  together,
}: {
  title: string;
  photos: Asset[];
  /** Those its box ticks. */
  together: Asset[];
}) {
  const pickedIds = useSelection((s) => s.pickedIds);
  const ticked = photos.filter((photo) => pickedIds.has(photo.id));
  const every = together.every((photo) => pickedIds.has(photo.id));

  return (
    <div className="flex h-full items-center gap-2.5 px-5">
      <Label className="font-semibold">
        <Checkbox
          checked={every || (ticked.length > 0 && "indeterminate")}
          onCheckedChange={() =>
            selectionStore.actions.tick(
              (every ? ticked : together).map((photo) => photo.id),
              !every,
            )
          }
        />
        {title}
      </Label>
      <span className="text-muted-foreground">
        {ticked.length > 0 && `${ticked.length.toLocaleString()} of `}
        {pluralize(photos.length, "photo")}
      </span>
    </div>
  );
}
