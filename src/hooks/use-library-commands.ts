import type { Command } from "@/lib/commands";

import { useChooseFolder } from "@/hooks/use-choose-folder";
import { useNewCollection } from "@/hooks/use-new-collection";

export function useLibraryCommands() {
  const chooseFolder = useChooseFolder();
  const newCollection = useNewCollection();

  return {
    importFolder: { label: "Import folder…", run: () => void chooseFolder() },
    addSource: { label: "Add source…", run: () => void chooseFolder({ keep: true }) },
    newCollection: { label: "New collection", run: () => void newCollection() },
  } satisfies Record<string, Command>;
}
