import type { Command } from "@/lib/commands";

import { useImportPhotos } from "@/hooks/use-import-photos";
import { useNewCollection } from "@/hooks/use-new-collection";

export function useLibraryCommands() {
  const importPhotos = useImportPhotos();
  const newCollection = useNewCollection();

  return {
    importFolder: { label: "Import folder…", run: () => void importPhotos() },
    newCollection: { label: "New collection", run: () => void newCollection() },
  } satisfies Record<string, Command>;
}
