import { useHotkey } from "@tanstack/react-hotkeys";

import { focusedMenuElement, openContextMenu, photoElement } from "@/lib/context-menu";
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

  useHotkey(
    SHORTCUTS.contextMenu,
    () => {
      const row = focusedMenuElement();
      const { focusedId } = selectionStore.state;
      const focused = visible.find((asset) => asset.id === focusedId);
      // A row that was only clicked keeps focus while the arrow keys move through the photos.
      const element = focused && !row?.matches(":focus-visible") ? photoElement(focused.id) : row;
      if (element) openContextMenu(element);
      else if (focused) uiStore.actions.requestPhotoMenu(focused.id);
    },
    { ignoreInputs: true },
  );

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
