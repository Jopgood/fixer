import { ImageDownIcon, ImagesIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { FolderScanning } from "@/components/sources/folder-scanning";
import { PhotoDay } from "@/components/sources/photo-day";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useSourcePreview, useUpdateSource, type FolderPhoto, type SourceState } from "@/lib/api/sources";
import { groupByDay, isChosen, isInRange, leaveOut, placeNoun, unticked } from "@/lib/folder-photos";
import { pluralize } from "@/lib/format";

const PAGE = 60;

/** The photos a source has that a sync would bring in, read only when asked for and a page at a time. */
export function SourcePreview({
  source,
  hasSynced,
  columns,
}: {
  source: SourceState;
  hasSynced: boolean;
  columns: number;
}) {
  const [asked, setCount] = useState(0);
  const count = source.connected ? asked : 0;
  const { data, progress, error, isPlaceholderData } = useSourcePreview(source, count);
  const { mutate: save } = useUpdateSource(source.id);
  const { from, to, leftOut } = source;

  const photos = useMemo(
    () => (data?.photos ?? []).filter((photo) => isInRange(photo.takenAt, from, to)),
    [data, from, to],
  );
  const days = useMemo(() => groupByDay(photos), [photos]);
  const changed = useMemo(() => unticked(photos, leftOut), [photos, leftOut]);

  const onChoose = useCallback(
    (some: FolderPhoto[], chosen: boolean) =>
      save((saved) => ({ leftOut: leaveOut(saved.leftOut, some, chosen) })),
    [save],
  );
  const onToggle = useCallback(
    (photo: FolderPhoto) => onChoose([photo], !isChosen(photo, changed)),
    [onChoose, changed],
  );

  const showPhotos = source.connected && (
    <Button variant="outline" size="sm" onClick={() => setCount(PAGE)}>
      <ImagesIcon data-icon="inline-start" />
      Show photos
    </Button>
  );

  if (count === 0) {
    if (hasSynced) {
      return (
        showPhotos && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground">See photos that have not been added yet.</p>
            {showPhotos}
          </div>
        )
      );
    }
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ImageDownIcon />
          </EmptyMedia>
          <EmptyTitle>Nothing from here yet</EmptyTitle>
          <EmptyDescription>
            {source.linked
              ? "Sync to link the photos in this folder."
              : `Sync to copy the photos in this ${placeNoun(source.path)} into your vault.`}{" "}
            Show them first to choose which.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{showPhotos}</EmptyContent>
      </Empty>
    );
  }

  if (!data) {
    return (
      <FolderScanning path={source.path} progress={progress} error={error} onCancel={() => setCount(0)} />
    );
  }

  return (
    <section aria-label="Not added yet" className="flex flex-col gap-6.5">
      <div className="flex items-center gap-2.5">
        <h2 className="text-sm font-semibold">Not added yet</h2>
        <span className="text-muted-foreground">
          {data.more ? `First ${photos.length.toLocaleString()}` : pluralize(photos.length, "photo")}
        </span>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setCount(0)}>
          Hide
        </Button>
      </div>
      {photos.length === 0 && !isPlaceholderData && (
        <p className="text-muted-foreground">
          {from || to
            ? "Nothing new was taken in these dates."
            : `There’s nothing new in this ${placeNoun(source.path)}.`}
        </p>
      )}
      {days.map((day) => (
        <PhotoDay
          key={day.key}
          day={day}
          folder={source.path}
          changed={changed}
          columns={columns}
          rows={Infinity}
          onToggle={onToggle}
          onChoose={onChoose}
        />
      ))}
      {isPlaceholderData ? (
        <p role="status" className="self-center text-muted-foreground tabular-nums">
          {progress
            ? `Looking through ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}…`
            : "Looking…"}
        </p>
      ) : (
        data.more && (
          <Button
            variant="outline"
            size="sm"
            className="self-center"
            onClick={() => setCount((old) => old + PAGE)}
          >
            Load {PAGE} more
          </Button>
        )
      )}
    </section>
  );
}
