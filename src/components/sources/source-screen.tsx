import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { AddedPhotos } from "@/components/sources/added-photos";
import { ConnectedDot } from "@/components/sources/connected-dot";
import { LastSync } from "@/components/sources/last-sync";
import { LinkedNotices } from "@/components/sources/linked-notices";
import { SourcePreview } from "@/components/sources/source-preview";
import { SourcePanel } from "@/components/sources/source-panel";
import { SyncProgress } from "@/components/sources/sync-progress";
import { useElementSize } from "@/hooks/use-element-size";
import { useAssets, type Asset } from "@/lib/api/assets";
import { useReplacingSourceId, useSyncingSourceId } from "@/lib/api/library";
import { syncsQueryOptions, useCopies, type SourceState } from "@/lib/api/sources";
import { formatDay, formatDayOfYear } from "@/lib/format";
import { isDisk } from "@/lib/folder-photos";
import { thumbColumns } from "@/lib/grid";
import { totalSize } from "@/lib/originals";

function addedOn(at: string) {
  const day = formatDay(at);
  return `Added ${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day}`;
}

/** One source: what it has brought in, and its rules. */
export function SourceScreen({ source }: { source: SourceState }) {
  const { data: syncs } = useQuery(syncsQueryOptions(source.id));
  const copies = useCopies(source);
  const assets = useAssets();
  const syncing = useSyncingSourceId() === source.id;
  const replacing = useReplacingSourceId() === source.id;
  const listRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(listRef);

  // An import gives its photos the time it's recorded under.
  const byImport = useMemo(() => {
    const groups = new Map<string, Asset[]>(syncs?.map((sync) => [sync.importedAt, []]));
    for (const asset of assets) groups.get(asset.importedAt)?.push(asset);
    return [...groups].filter(([, brought]) => brought.length > 0);
  }, [assets, syncs]);
  const linked = useMemo(() => assets.filter(({ link }) => link?.source === source.id), [assets, source.id]);
  const replaced = useMemo(() => {
    const times = new Set(syncs?.map((sync) => sync.importedAt));
    return syncs ? linked.filter(({ importedAt }) => !times.has(importedAt)) : [];
  }, [linked, syncs]);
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
            {source.linked && !syncing && <LinkedNotices source={source} assets={linked} />}
            {latest && <LastSync sync={latest} source={source} />}
            {size && syncs && !syncing && !replacing && (
              <SourcePreview
                source={source}
                hasSynced={latest !== undefined || copies.count > 0 || replaced.length > 0}
                columns={thumbColumns(size.width)}
              />
            )}
            {size && replaced.length > 0 && (
              <AddedPhotos
                title="Linked in place of copies"
                reviewName={source.name}
                sourceName={source.name}
                assets={replaced}
                columns={thumbColumns(size.width)}
              />
            )}
            {size &&
              byImport.map(([at, brought]) => (
                <AddedPhotos
                  key={at}
                  title={addedOn(at)}
                  reviewName={`${source.name}, ${formatDayOfYear(at)}`}
                  sourceName={source.name}
                  assets={brought}
                  columns={thumbColumns(size.width)}
                />
              ))}
          </div>
        </div>
        <SourcePanel source={source} syncs={syncs ?? []} linkedSize={totalSize(linked)} />
      </div>
    </div>
  );
}
