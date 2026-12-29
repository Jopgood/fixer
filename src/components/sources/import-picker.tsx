import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";

import { DateRangeFields, type DateRange } from "@/components/sources/date-range-fields";
import { KeepAsSource, type Keeping } from "@/components/sources/keep-as-source";
import { PhotoDay } from "@/components/sources/photo-day";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useElementSize } from "@/hooks/use-element-size";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useLibraryBusy } from "@/lib/api/library";
import { useSaveSource, type FolderPhoto, type FolderScan } from "@/lib/api/sources";
import {
  choose,
  groupByDay,
  isChosen,
  isInRange,
  leftOutOf,
  placeNoun,
  wasDeleted,
} from "@/lib/folder-photos";
import { pluralize } from "@/lib/format";
import { thumbColumns } from "@/lib/grid";
import { reported } from "@/lib/query-client";
import { cn } from "@/lib/utils";

const EVERYTHING: DateRange = { from: "", to: "" };

/** Choose which of a folder's photos to import, by date and then one by one. */
export function ImportPicker({ scan }: { scan: FolderScan }) {
  const { path, name, photos, videos, lastImport } = scan;
  const navigate = useNavigate();
  const busy = useLibraryBusy();
  const saveSource = useSaveSource();
  const { importPhotos } = useImportPhotos();
  const listRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(listRef);

  const sinceLast: DateRange | null = lastImport ? { from: lastImport.slice(0, 16), to: "" } : null;
  const [range, setRange] = useState(sinceLast ?? EVERYTHING);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [keeping, setKeeping] = useState<Keeping>({ keep: false, name: "", automatic: false });

  const [review, setReview] = useState(true);

  const inRange = useMemo(
    () => photos.filter((photo) => isInRange(photo.takenAt, range.from, range.to)),
    [photos, range],
  );
  const newOutside = useMemo(
    () =>
      photos.filter(({ status, takenAt }) => status === "new" && !isInRange(takenAt, range.from, range.to))
        .length,
    [photos, range],
  );
  const days = useMemo(() => groupByDay(inRange), [inRange]);
  const chosen = useMemo(() => inRange.filter((photo) => isChosen(photo, changed)), [inRange, changed]);

  const onChoose = useCallback(
    (some: FolderPhoto[], wanted: boolean) => setChanged((old) => choose(old, some, wanted)),
    [],
  );
  const onToggle = useCallback(
    (photo: FolderPhoto) => setChanged((old) => choose(old, [photo], !isChosen(photo, old))),
    [],
  );

  const start = async () => {
    const options = {
      photos: chosen.map((photo) => photo.path),
      bringBackPhotos: chosen.filter(wasDeleted).map((photo) => photo.path),
      review,
    };
    if (!keeping.keep) {
      await navigate({ to: "/photos" });
      return importPhotos(path, options);
    }
    const source = await saveSource.mutateAsync({
      id: "",
      name: keeping.name.trim() || name,
      path,
      from: range.from,
      to: "",
      automatic: keeping.automatic,
      review,
      leftOut: leftOutOf(photos, chosen, range.from),
    });
    await navigate({ to: "/sources/$sourceId", params: { sourceId: source.id }, replace: true });
    if (chosen.length) await importPhotos(path, { ...options, sourceId: source.id });
  };

  const presets = [
    ...(sinceLast ? [{ label: "Since last import", range: sinceLast }] : []),
    { label: "Everything", range: EVERYTHING },
  ];

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="flex w-74 flex-none flex-col gap-4 overflow-y-auto border-r p-5">
        <h2 className="font-semibold">Taken between</h2>
        <DateRangeFields
          value={range}
          onSave={async (change) => setRange((old) => ({ ...old, ...change }))}
        />
        <div role="group" aria-label="Dates" className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const active = preset.range.from === range.from && preset.range.to === range.to;
            return (
              <Button
                key={preset.label}
                variant="outline"
                size="sm"
                aria-pressed={active}
                onClick={() => setRange(preset.range)}
                className={cn(
                  "rounded-full bg-transparent font-normal text-muted-foreground shadow-none dark:bg-transparent",
                  active && "bg-accent text-foreground dark:bg-accent",
                )}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
        {newOutside > 0 && (
          <p className="text-muted-foreground">
            {pluralize(newOutside, "new photo")} {newOutside === 1 ? "has" : "have"} no date or{" "}
            {newOutside === 1 ? "was" : "were"} taken outside these dates.{" "}
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setRange(EVERYTHING)}>
              Show everything
            </Button>
          </p>
        )}
        {videos > 0 && (
          <p className="text-muted-foreground">
            {pluralize(videos, "video")} in the {placeNoun(path)} {videos === 1 ? "is" : "are"} left out.
          </p>
        )}
        <Separator />
        <KeepAsSource
          path={path}
          value={keeping}
          onChange={(change) => setKeeping((old) => ({ ...old, ...change }))}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div ref={listRef} className="flex min-h-full flex-col gap-6.5">
            {days.length === 0 && (
              <Empty>
                <EmptyHeader>
                  <EmptyDescription>
                    {photos.length
                      ? `No photos in this ${placeNoun(path)} were taken in these dates.`
                      : `There are no photos in this ${placeNoun(path)}.`}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {size &&
              days.map((day) => (
                <PhotoDay
                  key={day.key}
                  day={day}
                  folder={path}
                  changed={changed}
                  columns={thumbColumns(size.width)}
                  onToggle={onToggle}
                  onChoose={onChoose}
                />
              ))}
          </div>
        </div>
        <footer className="flex flex-none items-center justify-end gap-2 border-t px-5 py-3">
          <Label className="mr-auto font-normal">
            <Checkbox checked={review} onCheckedChange={(checked) => setReview(checked === true)} />
            Review them afterwards
          </Label>
          <Button variant="outline" size="sm" onClick={() => void navigate({ to: "/photos" })}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={busy || saveSource.isPending || (!chosen.length && !keeping.keep)}
            onClick={() => void start().catch(reported)}
          >
            {chosen.length
              ? `Import ${pluralize(chosen.length, "photo")}`
              : keeping.keep
                ? "Add source"
                : "Import"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
