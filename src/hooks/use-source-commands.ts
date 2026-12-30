import { useNavigate } from "@tanstack/react-router";

import { useImportPhotos } from "@/hooks/use-import-photos";
import { useTakeOutSource } from "@/hooks/use-take-out-source";
import { useIsStoppingImport, useLibraryBusy, useStopImport, useSyncingSourceId } from "@/lib/api/library";
import type { SourceState } from "@/lib/api/sources";
import { revealInFinder } from "@/lib/api/vault";
import type { Command } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { uiStore } from "@/stores/ui-store";

export function useSourceCommands() {
  const navigate = useNavigate();
  const busy = useLibraryBusy();
  const { syncSource } = useImportPhotos();
  const takeOut = useTakeOutSource();
  const syncingId = useSyncingSourceId();
  const { mutateAsync: stopImport } = useStopImport();
  const stopping = useIsStoppingImport();

  return (source: SourceState) =>
    ({
      goTo: {
        label: `Go to source ${source.name}`,
        run: () => void navigate({ to: "/sources/$sourceId", params: { sourceId: source.id } }),
      },
      sync: {
        label: "Sync now",
        run: () => void syncSource(source),
        enabled: source.connected && !busy,
      },
      stop: {
        label: "Stop syncing",
        run: () => void stopImport().catch(reported),
        enabled: source.id === syncingId && !stopping,
      },
      reveal: {
        label: "Show in Finder",
        run: () => void revealInFinder(source.path).catch(reported),
        enabled: source.connected,
      },
      remove: source.linked
        ? { label: "Disconnect…", run: () => uiStore.actions.askToDisconnect(source.id) }
        : { label: "Remove source", run: () => takeOut(source) },
    }) satisfies Record<string, Command>;
}
