import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { AddedPhotos } from "@/components/sources/added-photos";
import { ConnectedDot } from "@/components/sources/connected-dot";
import { LastSync } from "@/components/sources/last-sync";
import { LinkedNotices } from "@/components/sources/linked-notices";
import { SourcePreview } from "@/components/sources/source-preview";
import { SourcePanel } from "@/components/sources/source-panel";
import { SkippedNotice } from "@/components/sources/skipped-notice";
import { SwapProgress } from "@/components/sources/swap-progress";
import { SyncProgress } from "@/components/sources/sync-progress";
import { useElementSize } from "@/hooks/use-element-size";
import { useAssets, type Asset } from "@/lib/api/assets";
import { useCopyingSourceId, useReplacingSourceId, useSyncingSourceId } from "@/lib/api/library";
import { syncsQueryOptions, useCopies, type SourceState } from "@/lib/api/sources";
import { formatDay, formatDayOfYear } from "@/lib/format";
import { isDisk } from "@/lib/folder-photos";
import { thumbColumns } from "@/lib/grid";
import { sourcePhotos } from "@/lib/originals";
import { useActivity } from "@/stores/activity-store";

function addedOn(at: string) {
  const day = formatDay(at);
  return `Added ${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day}`;
}

/** One source: what it has brought in, and its rules. */
export function SourceScreen({ source }: { source: SourceState }) {
  const { data: brought } = useQuery(syncsQueryOptions(source.id));
  const syncs = useMemo(() => brought?.filter((sync) => !sync.replacedLinks), [brought]);
  const copies = useCopies(source);
  const assets = useAssets();
  const syncing = useSyncingSourceId() === source.id;
  const replacing = useReplacingSourceId() === source.id;
  const copying = useCopyingSourceId() === source.id;
  const running = syncing || replacing || copying;
  const skipped = useActivity((s) => (s.skipped?.sourceId === source.id ? s.skipped.count : 0));
  const listRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(listRef);

  // An import gives its photos the time it's recorded under.
  const byImport = useMemo(() => {
    const groups = new Map<string, Asset[]>(syncs?.map((sync) => [sync.importedAt, []]));
    for (const asset of assets) groups.get(asset.importedAt)?.push(asset);
    return [...groups].filter(([, photos]) => photos.length > 0);
  }, [assets, syncs]);
  const { linked, copied } = useMemo(
    () => sourcePhotos(assets, source.id, brought ?? []),
    [assets, source.id, brought],
  );
  // Photos in the vault before this source, so not from any of its syncs.
  const swapped = useMemo(() => {
    const times = new Set(syncs?.map((sync) => sync.importedAt));
    const older = (photos: Asset[]) => photos.filter(({ importedAt }) => !times.has(importedAt));
    return [
      { title: "Linked in place of copies", photos: syncs ? older(linked) : [] },
      { title: "Copied in place of links", photos: syncs ? older(copied) : [] },
    ].filter(({ photos }) => photos.length > 0);
  }, [linked, copied, syncs]);
  const latest = syncs?.[0];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "Sources", page: source.name }}>
        <span className="flex items-center gap-2 text-muted-foreground">
          {source.connected ? (
            <>
              <ConnectedDot />
              <span aria-hidden>Connected</span>
            </>
          ) : isDisk(source.path) && !source.linked ? (
            "Not plugged in"
          ) : (
            "Not connected"
          )}
        </span>
      </BrowserTopbar>
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-5">
          <div ref={listRef} className="flex min-h-full flex-col gap-6.5">
            {syncing && <SyncProgress linked={source.linked} />}
            {replacing && (
              <SwapProgress
                verb="Replacing"
                note="Checking each original before its copy is moved to the Trash."
              />
            )}
            {copying && <SwapProgress verb="Copying" note="Original files are not changed." />}
            {skipped > 0 && !running && <SkippedNotice source={source} count={skipped} />}
            {(source.linked || linked.length > 0) && !running && (
              <LinkedNotices source={source} assets={linked} />
            )}
            {latest && <LastSync sync={latest} source={source} />}
            {size && syncs && !running && (
              <SourcePreview
                source={source}
                hasSynced={
                  latest !== undefined ||
                  (source.linked && copies.count > 0) ||
                  swapped.length > 0 ||
                  skipped > 0
                }
                columns={thumbColumns(size.width)}
              />
            )}
            {size &&
              swapped.map(({ title, photos }) => (
                <AddedPhotos
                  key={title}
                  title={title}
                  reviewName={source.name}
                  sourceName={source.name}
                  assets={photos}
                  columns={thumbColumns(size.width)}
                />
              ))}
            {size &&
              byImport.map(([at, photos]) => (
                <AddedPhotos
                  key={at}
                  title={addedOn(at)}
                  reviewName={`${source.name}, ${formatDayOfYear(at)}`}
                  sourceName={source.name}
                  assets={photos}
                  columns={thumbColumns(size.width)}
                />
              ))}
          </div>
        </div>
        <SourcePanel source={source} syncs={syncs ?? []} linked={linked} copied={copied.length} />
      </div>
    </div>
  );
}
