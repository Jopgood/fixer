import { useHotkey } from "@tanstack/react-hotkeys";

import { SHORTCUTS } from "@/lib/shortcuts";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

import { useLibraryBusy } from "@/lib/api/library";
import { useRebuild } from "@/hooks/use-rebuild";
import { useTauriEvent } from "@/hooks/use-tauri-event";
import { useViewAssets } from "@/hooks/use-view-assets";

export function useVaultHotkeys() {
  const rebuild = useRebuild();
  const busy = useLibraryBusy();
  const { visible } = useViewAssets();

  useHotkey(SHORTCUTS.commandMenu, () => uiStore.actions.openCommandMenu());
  useHotkey(SHORTCUTS.rebuildIndex, rebuild, { enabled: !busy });

  // ⌘A arrives from the app menu, not the keyboard (see menu.rs).
  useTauriEvent("select-all", () => {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      active.select();
    } else if (visible.length) {
      selectionStore.actions.selectAll(visible.map((asset) => asset.id));
    }
  });
}
