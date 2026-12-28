import { useQuery } from "@tanstack/react-query";
import { ImageDownIcon } from "lucide-react";
import { useMemo, useRef } from "react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { AddedPhotos } from "@/components/sources/added-photos";
import { ConnectedDot } from "@/components/sources/connected-dot";
import { LastSync } from "@/components/sources/last-sync";
import { SourcePanel } from "@/components/sources/source-panel";
import { SyncProgress } from "@/components/sources/sync-progress";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useElementSize } from "@/hooks/use-element-size";
import { useAssets, type Asset } from "@/lib/api/assets";
import { useSyncingSourceId } from "@/lib/api/library";
import { syncsQueryOptions, type SourceState } from "@/lib/api/sources";
import { isCard, placeNoun } from "@/lib/folder-photos";
import { thumbColumns } from "@/lib/grid";

/** One source: what it has brought in, and its rules. */
export function SourceScreen({ source }: { source: SourceState }) {
  const { data: syncs } = useQuery(syncsQueryOptions(source.id));
  const assets = useAssets();
  const syncing = useSyncingSourceId() === source.id;
  const listRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(listRef);

  // An import gives its photos the time it's recorded under.
  const byImport = useMemo(() => {
    const groups = new Map<string, Asset[]>(syncs?.map((sync) => [sync.importedAt, []]));
    for (const asset of assets) groups.get(asset.importedAt)?.push(asset);
    return [...groups].filter(([, brought]) => brought.length > 0);
  }, [assets, syncs]);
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
          ) : isCard(source.path) ? (
            "Not plugged in"
          ) : (
            "Not connected"
          )}
        </span>
      </BrowserTopbar>
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-5">
          <div ref={listRef} className="flex min-h-full flex-col gap-6.5">
            {syncing && <SyncProgress />}
            {latest && <LastSync sync={latest} source={source} />}
            {syncs && !latest && !syncing && (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ImageDownIcon />
                  </EmptyMedia>
                  <EmptyTitle>Nothing from here yet</EmptyTitle>
                  <EmptyDescription>
                    A sync copies this {placeNoun(source.path)}’s new photos into your vault. If you only want
                    some, set the dates first.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {size &&
              byImport.map(([at, brought]) => (
                <AddedPhotos key={at} at={at} assets={brought} columns={thumbColumns(size.width)} />
              ))}
          </div>
        </div>
        <SourcePanel source={source} syncs={syncs ?? []} />
      </div>
    </div>
  );
}
