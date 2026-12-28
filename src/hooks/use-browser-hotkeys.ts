import { useHotkeys } from "@tanstack/react-hotkeys";

import { deleteHotkey, SHORTCUTS } from "@/lib/shortcuts";
import { selectionStore } from "@/stores/selection-store";
import { uiStore, useUi } from "@/stores/ui-store";

import { useEditTargets } from "@/hooks/use-edit-targets";
import { useKeyCommands } from "@/hooks/use-key-commands";

/**
 * The grid's single-key shortcuts. They yield to typing in a field, and an
 * open dialog or Present mode suspends them (each is an exclusive scope).
 */
export function useBrowserHotkeys() {
  const { selection, viewing, photo } = useKeyCommands();
  const { focused } = useEditTargets();
  const loupe = useUi((s) => s.loupe);

  useHotkeys([
    ...[...selection, ...viewing].map((command) => ({
      hotkey: command.shortcut,
      callback: command.run,
      options: { enabled: command.enabled },
    })),
    deleteHotkey(photo.delete),
    // In the menu, C labels each collection; the key opens the menu at them.
    {
      hotkey: SHORTCUTS.addToCollection,
      callback: () => uiStore.actions.openCommandMenu("add to "),
      options: { enabled: focused !== null },
    },
    // Like Quick Look in Finder: the same key opens and closes. Holding it down doesn't flicker.
    {
      hotkey: SHORTCUTS.toggleLarge,
      callback: () => uiStore.actions.setLoupe(!loupe),
      options: { enabled: focused !== null, requireReset: true },
    },
    {
      hotkey: SHORTCUTS.back,
      callback: () => (loupe ? uiStore.actions.setLoupe(false) : selectionStore.actions.clear()),
      // Escape in a field belongs to the field: it undoes the edit there.
      options: { ignoreInputs: true },
    },
  ]);
}
