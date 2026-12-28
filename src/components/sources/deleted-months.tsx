import { useRef } from "react";

import { DeletedMonth } from "@/components/sources/deleted-month";
import { useElementSize } from "@/hooks/use-element-size";
import type { FolderPhoto } from "@/lib/api/sources";
import { placeNoun, type PhotoGroup } from "@/lib/folder-photos";
import { thumbColumns } from "@/lib/grid";

export function DeletedMonths({
  months,
  folder,
  selected,
  onToggle,
  onSelect,
}: {
  months: PhotoGroup[];
  folder: string;
  selected: ReadonlySet<string>;
  onToggle: (photo: FolderPhoto) => void;
  onSelect: (photos: FolderPhoto[], selected: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);

  return (
    <div ref={ref} className="flex flex-col gap-6.5">
      <p className="max-w-prose text-muted-foreground">
        Photos in Recently Deleted come back with their tags and rating. Ones deleted for good are copied from
        the {placeNoun(folder)} again and come back as new.
      </p>
      {size &&
        months.map((month) => (
          <DeletedMonth
            key={month.key}
            month={month}
            folder={folder}
            selected={selected}
            columns={thumbColumns(size.width)}
            onToggle={onToggle}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
}
