import { useEffect } from "react";

import type { Asset } from "@/lib/api/assets";
import { openContextMenu, photoElement } from "@/lib/context-menu";
import { uiStore, useUi } from "@/stores/ui-store";

/** Open the menu asked for on a photo that is scrolled away, and so has no tile yet. */
export function usePhotoMenuRequest({
  assets,
  columns,
  scrollToRow,
}: {
  assets: Asset[];
  columns: number;
  scrollToRow: (row: number) => void;
}) {
  const requested = useUi((s) => s.photoMenuRequest);

  // No dependencies: the tile appears in a later render, once the grid has scrolled.
  useEffect(() => {
    if (requested === null) return;
    const index = assets.findIndex((asset) => asset.id === requested);
    const tile = photoElement(requested);
    if (index >= 0 && !tile) {
      scrollToRow(Math.floor(index / columns));
      return;
    }
    uiStore.actions.clearPhotoMenuRequest();
    if (tile) openContextMenu(tile);
  });
}
