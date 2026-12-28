import type { KeyCommand } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";

import { useCurrentView } from "@/hooks/use-current-view";
import { useMovePhotos } from "@/hooks/use-move-photos";
import { useSelectedPhotos } from "@/hooks/use-selected-photos";

/** What can be done to photos selected in Recently Deleted. */
export function useDeletedCommands() {
  const view = useCurrentView();
  const { ids } = useSelectedPhotos();
  const { restore } = useMovePhotos();
  const enabled = view?.kind === "deleted" && ids.length > 0;

  return {
    restore: { label: "Restore", shortcut: SHORTCUTS.restore, run: restore, enabled },
    deleteForGood: {
      label: "Delete for good…",
      shortcut: SHORTCUTS.deleteForGood,
      run: () => uiStore.actions.askToDeleteForGood(ids),
      enabled,
    },
  } satisfies Record<string, KeyCommand>;
}
