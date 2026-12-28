import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { useImportPhotos } from "@/hooks/use-import-photos";
import { useIsStoppingImport, useLibraryBusy, useStopImport, useSyncingSourceId } from "@/lib/api/library";
import { useRemoveSource, useSaveSource, type SourceState } from "@/lib/api/sources";
import { revealInFinder } from "@/lib/api/vault";
import type { Command } from "@/lib/commands";
import { reported } from "@/lib/query-client";
import { closeWithVault } from "@/lib/vault-toasts";

export function useSourceCommands() {
  const navigate = useNavigate();
  const busy = useLibraryBusy();
  const { syncSource } = useImportPhotos();
  const removeSource = useRemoveSource();
  const syncingId = useSyncingSourceId();
  const { mutateAsync: stopImport } = useStopImport();
  const stopping = useIsStoppingImport();
  const saveSource = useSaveSource();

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
      remove: {
        label: "Remove source",
        run: () =>
          // `mutate`'s own callbacks are dropped once the menu this was picked from closes.
          void (source.id === syncingId ? stopImport() : Promise.resolve())
            .then(() => removeSource.mutateAsync(source.id))
            .then(() =>
              closeWithVault(
                toast(`Removed ${source.name}`, {
                  description: "Every photo it brought in is still here.",
                  action: { label: "Undo", onClick: () => saveSource.mutate(source) },
                }),
              ),
            )
            .catch(reported),
      },
    }) satisfies Record<string, Command>;
}
