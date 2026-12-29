import { useNavigate } from "@tanstack/react-router";

import { useSaveSource, useSources } from "@/lib/api/sources";
import { fileName } from "@/lib/folder-photos";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { uiStore } from "@/stores/ui-store";

/** Pick a folder, keep it as a source and open its page. Nothing is read until it's synced. */
export function useAddSource() {
  const navigate = useNavigate();
  const sources = useSources();
  const saveSource = useSaveSource();

  return async () => {
    const path = await pickFolder("Choose a card or folder to add").catch(() => null);
    if (!path) return;
    const known = sources.find((source) => source.path === path);
    const added =
      known ??
      (await saveSource
        .mutateAsync({
          id: "",
          name: fileName(path),
          path,
          from: "",
          to: "",
          automatic: false,
          review: true,
          leftOut: [],
        })
        .catch(reported));
    if (!added) return;
    if (!known) uiStore.actions.nameSource();
    await navigate({ to: "/sources/$sourceId", params: { sourceId: added.id } });
  };
}
