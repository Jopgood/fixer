import { Link, useNavigate } from "@tanstack/react-router";
import { Undo2Icon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { DeletedMonths } from "@/components/sources/deleted-months";
import { FolderScanning } from "@/components/sources/folder-scanning";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useLibraryBusy } from "@/lib/api/library";
import { useFolderScan, type FolderPhoto, type SourceState } from "@/lib/api/sources";
import {
  choose,
  DELETED_STATUS,
  DELETED_TABS,
  groupByMonth,
  isChosen,
  isInRange,
  placeNoun,
  wasDeleted,
  type DeletedTab,
} from "@/lib/folder-photos";

/** What a source still has of the photos deleted here, to bring back the ones wanted. */
export function DeletedBeforeScreen({
  source,
  tab,
  onTab,
}: {
  source: SourceState;
  tab: DeletedTab | undefined;
  onTab: (tab: DeletedTab | undefined) => void;
}) {
  const navigate = useNavigate();
  const busy = useLibraryBusy();
  const { importPhotos } = useImportPhotos();
  const { data: scan, progress, error } = useFolderScan(source.path);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const { from, to } = source;
  const deleted = useMemo(
    () => (scan?.photos ?? []).filter((photo) => wasDeleted(photo) && isInRange(photo.takenAt, from, to)),
    [scan, from, to],
  );
  const months = useMemo(
    () => groupByMonth(tab ? deleted.filter((photo) => photo.status === DELETED_STATUS[tab]) : deleted),
    [deleted, tab],
  );
  const recent = deleted.filter((photo) => photo.status === "recentlyDeleted").length;
  const tabs = [
    { value: "all", label: "All", count: deleted.length },
    { value: "recent", label: "Recently Deleted", count: recent },
    { value: "gone", label: "Deleted for good", count: deleted.length - recent },
  ];

  const onSelect = useCallback(
    (photos: FolderPhoto[], wanted: boolean) => setSelected((old) => choose(old, photos, wanted)),
    [],
  );
  const onToggle = useCallback(
    (photo: FolderPhoto) => setSelected((old) => choose(old, [photo], !isChosen(photo, old))),
    [],
  );

  const bringBack = async () => {
    const photos = [...selected];
    await navigate({ to: "/sources/$sourceId", params: { sourceId: source.id } });
    await importPhotos(source.path, { sourceId: source.id, photos, bringBackPhotos: photos });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar
        crumbs={{
          section: (
            <Link to="/sources/$sourceId" params={{ sourceId: source.id }} className="hover:text-foreground">
              {source.name}
            </Link>
          ),
          page: "Deleted before",
        }}
      >
        {scan && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Which deleted photos"
            value={tab ?? "all"}
            onValueChange={(value) => {
              if (value) onTab(DELETED_TABS.find((known) => known === value));
            }}
          >
            {tabs.map(({ value, label, count }) => (
              <ToggleGroupItem key={value} value={value} className="h-7 text-xs">
                {label} <span className="text-muted-foreground">{count.toLocaleString()}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </BrowserTopbar>
      {scan ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {months.length > 0 ? (
              <DeletedMonths
                months={months}
                folder={source.path}
                selected={selected}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            ) : (
              <Empty className="h-full">
                <EmptyHeader>
                  <EmptyDescription>
                    {deleted.length
                      ? "None of them are here."
                      : `None of the photos in this ${placeNoun(source.path)} were deleted.`}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
          <footer className="flex flex-none items-center gap-2 border-t px-5 py-3">
            <span className="mr-auto text-muted-foreground">
              {selected.size.toLocaleString()} of {deleted.length.toLocaleString()} selected
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!selected.size}
              onClick={() => setSelected(new Set())}
            >
              Clear selection
            </Button>
            <Button size="sm" disabled={busy || !selected.size} onClick={() => void bringBack()}>
              <Undo2Icon data-icon="inline-start" />
              Bring back {selected.size > 0 && selected.size.toLocaleString()}
            </Button>
          </footer>
        </>
      ) : (
        <FolderScanning
          path={source.path}
          progress={progress}
          error={error}
          onCancel={() => void navigate({ to: "/sources/$sourceId", params: { sourceId: source.id } })}
        />
      )}
    </div>
  );
}
