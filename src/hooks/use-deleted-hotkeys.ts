import { useHotkeys } from "@tanstack/react-hotkeys";

import { deleteHotkey, SHORTCUTS } from "@/lib/shortcuts";
import { selectionStore } from "@/stores/selection-store";

import { useDeletedCommands } from "@/hooks/use-deleted-commands";

export function useDeletedHotkeys() {
  const { restore, deleteForGood } = useDeletedCommands();

  useHotkeys([
    deleteHotkey(restore),
    deleteHotkey(deleteForGood),
    { hotkey: SHORTCUTS.back, callback: () => selectionStore.actions.clear() },
  ]);
}
