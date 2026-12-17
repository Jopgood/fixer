import { useHotkey } from "@tanstack/react-hotkeys";

import { SHORTCUTS } from "@/lib/shortcuts";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

import { useLibraryBusy } from "@/hooks/use-library-busy";
import { useRebuild } from "@/hooks/use-rebuild";
import { useTauriEvent } from "@/hooks/use-tauri-event";
import { useViewAssets } from "@/hooks/use-view-assets";

/** Shortcuts that work anywhere in an open vault. */
export function useVaultHotkeys() {
  const rebuild = useRebuild();
  const busy = useLibraryBusy();
  const { visible } = useViewAssets();

  useHotkey(SHORTCUTS.commandMenu, () => uiStore.actions.openCommandMenu());
  useHotkey(SHORTCUTS.rebuildIndex, rebuild, { enabled: !busy });

  // The stock Edit menu's Select All swallows ⌘A before the page sees it, so
  // the backend's own menu item sends this event instead (see lib.rs).
  useTauriEvent("select-all", () => {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      active.select();
    } else if (visible.length) {
      selectionStore.actions.selectAll(visible.map((asset) => asset.id));
    }
  });
}
