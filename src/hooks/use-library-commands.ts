import type { Command } from "@/lib/commands";

import { useAddSource } from "@/hooks/use-add-source";
import { useChooseFolder } from "@/hooks/use-choose-folder";
import { useNewCollection } from "@/hooks/use-new-collection";
import {
  useIsImporting,
  useIsStoppingImport,
  useReplacingSourceId,
  useStopImport,
  useSyncingSourceId,
} from "@/lib/api/library";
import { reported } from "@/lib/query-client";

export function useLibraryCommands() {
  const chooseFolder = useChooseFolder();
  const addSource = useAddSource();
  const importing = useIsImporting();
  const syncingId = useSyncingSourceId();
  const replacing = useReplacingSourceId() !== null;
  const stopping = useIsStoppingImport();
  const { mutateAsync: stopImport } = useStopImport();
  const newCollection = useNewCollection();

  return {
    importFolder: { label: "Import folder…", run: () => void chooseFolder() },
    addSource: { label: "Add source…", run: () => void addSource() },
    stopImport: {
      label: replacing ? "Stop replacing copies" : syncingId ? "Stop syncing" : "Stop importing",
      run: () => void stopImport().catch(reported),
      enabled: (importing || replacing || syncingId !== null) && !stopping,
    },
    newCollection: { label: "New collection", run: () => void newCollection() },
  } satisfies Record<string, Command>;
}
