import { useNavigate } from "@tanstack/react-router";

import { useSaveSource } from "@/lib/api/sources";
import { fileName } from "@/lib/folder-photos";
import { reported } from "@/lib/query-client";
import { uiStore } from "@/stores/ui-store";

/** Keep a folder as a source and open its page. Nothing is read until it's synced. */
export function useSaveNewSource() {
  const navigate = useNavigate();
  const saveSource = useSaveSource();

  const saveNewSource = async (path: string, linked: boolean) => {
    const added = await saveSource
      .mutateAsync({
        id: "",
        name: fileName(path),
        path,
        from: "",
        to: "",
        automatic: false,
        review: true,
        leftOut: [],
        linked,
        disconnected: false,
      })
      .catch(reported);
    if (!added) return false;
    uiStore.actions.nameSource();
    await navigate({ to: "/sources/$sourceId", params: { sourceId: added.id } });
    return true;
  };

  return { saveNewSource, saving: saveSource.isPending };
}
