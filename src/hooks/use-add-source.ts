import { useNavigate } from "@tanstack/react-router";

import { useSaveNewSource } from "@/hooks/use-save-new-source";
import { checkNewFolder, useSources } from "@/lib/api/sources";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { uiStore } from "@/stores/ui-store";

/** Pick a folder to keep as a source. A card's photos are always copied, so only a folder asks how. */
export function useAddSource() {
  const navigate = useNavigate();
  const sources = useSources();
  const { saveNewSource } = useSaveNewSource();

  return async () => {
    const path = await pickFolder("Choose a card or folder to add").catch(() => null);
    if (!path) return;
    const known = sources.find((source) => source.path === path);
    if (known) return navigate({ to: "/sources/$sourceId", params: { sourceId: known.id } });
    try {
      const { memoryCard, wasLinked } = await checkNewFolder(path);
      if (memoryCard) await saveNewSource(path, false);
      else uiStore.actions.askToAddSource({ path, wasLinked });
    } catch {
      reported();
    }
  };
}
