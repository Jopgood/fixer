import { useSources } from "@/lib/api/sources";
import type { Command } from "@/lib/commands";
import { originalState } from "@/lib/originals";
import { SHORTCUTS } from "@/lib/shortcuts";
import { uiStore } from "@/stores/ui-store";

import { useCurrentView } from "@/hooks/use-current-view";
import { useMovePhotos } from "@/hooks/use-move-photos";
import { useSelectedPhotos } from "@/hooks/use-selected-photos";

/** What can be done to photos selected in Recently Deleted. */
export function useDeletedCommands() {
  const view = useCurrentView();
  const { ids, targets } = useSelectedPhotos();
  const sources = useSources();
  const { restore } = useMovePhotos();
  const open = view?.kind === "deleted";
  const enabled = open && ids.length > 0;
  const inVault = targets.filter(({ link }) => !link).map(({ id }) => id);
  const [only] = targets;
  const linked = targets.length === 1 && only?.link ? only : null;

  return {
    restore: { label: "Restore", shortcut: SHORTCUTS.restore, run: restore, enabled },
    deleteForGood: {
      label: "Delete for good…",
      shortcut: SHORTCUTS.deleteForGood,
      run: () => uiStore.actions.askToDeleteForGood(inVault),
      enabled: open && inVault.length > 0,
    },
    deleteOriginal: {
      label: "Delete original…",
      run: () => {
        if (linked) uiStore.actions.askToDeleteOriginal(linked.id);
      },
      enabled: open && linked !== null && originalState(linked, sources) !== "offline",
    },
  } satisfies Record<string, Command>;
}
