import { useNavigate } from "@tanstack/react-router";
import { CloudIcon, LinkIcon } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";

import { DateRangeFields, type DateRange } from "@/components/sources/date-range-fields";
import { KeepAsSource, type Keeping } from "@/components/sources/keep-as-source";
import { PhotoDay } from "@/components/sources/photo-day";
import { StorageChoice } from "@/components/sources/storage-choice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { formatSize, pluralize } from "@/lib/format";
import { thumbColumns } from "@/lib/grid";
import { reported } from "@/lib/query-client";
import { cn } from "@/lib/utils";

/** Roughly what a preview and a thumbnail take up. */
const PREVIEW_BYTES = 720_000;

const EVERYTHING: DateRange = { from: "", to: "" };

/** Choose which of a folder's photos to import, by date and then one by one. */
export function ImportPicker({ scan }: { scan: FolderScan }) {
  const { path, name, photos, videos, lastImport, wasLinked, memoryCard } = scan;
  const navigate = useNavigate();
  const busy = useLibraryBusy();
  const saveSource = useSaveSource();
  const { importPhotos, linkPhotos } = useImportPhotos();
  const listRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(listRef);

  const sinceLast: DateRange | null = lastImport ? { from: lastImport.slice(0, 16), to: "" } : null;
  const [range, setRange] = useState(sinceLast ?? EVERYTHING);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [keeping, setKeeping] = useState<Keeping>({
    keep: false,
    linked: false,
    name: "",
    automatic: false,
  });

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

  const { linked } = keeping;
  const keepsSource = keeping.keep || linked;
  const onlineOnly = chosen.filter((photo) => photo.onlineOnly).length;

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
    if (!keepsSource) {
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
      linked,
      disconnected: false,
    });
    await navigate({ to: "/sources/$sourceId", params: { sourceId: source.id }, replace: true });
    if (!chosen.length) return;
    if (linked) await linkPhotos(source, options, wasLinked);
    else await importPhotos(path, { ...options, sourceId: source.id });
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
        {memoryCard ? (
          <p className="text-muted-foreground">Photos on memory cards are always copied.</p>
        ) : (
          <StorageChoice
            linked={linked}
            onChange={(linked) => setKeeping((old) => ({ ...old, linked }))}
            copyNote={`Uses ${formatSize(chosen.reduce((sum, photo) => sum + photo.size, 0))} on this Mac.`}
            linkNote={`Uses about ${formatSize(chosen.length * PREVIEW_BYTES)} for previews. Originals are not backed up by Fixer.`}
          />
        )}
        {linked && wasLinked && (
          <Alert>
            <LinkIcon />
            <AlertTitle>Previously linked folder</AlertTitle>
            <AlertDescription>Saved tags and ratings will be restored.</AlertDescription>
          </Alert>
        )}
        {onlineOnly > 0 && (
          <Alert>
            <CloudIcon />
            <AlertTitle>Some photos are online only</AlertTitle>
            <AlertDescription>
              {linked
                ? "They will have no preview until downloaded."
                : `Importing downloads ${pluralize(onlineOnly, "photo")}.`}
            </AlertDescription>
          </Alert>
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
            disabled={busy || saveSource.isPending || (!chosen.length && !keepsSource)}
            onClick={() => void start().catch(reported)}
          >
            {chosen.length
              ? `${linked ? "Link" : "Import"} ${pluralize(chosen.length, "photo")}`
              : keepsSource
                ? "Add source"
                : "Import"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
