import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * Present mode shows what's on screen: its favourites, or all of it if none
 * are favourites, starting from the photo in focus.
 */
export function usePresent() {
  const { visible } = useViewAssets();

  return () => {
    const favourites = visible.filter((asset) => asset.favorite);
    const list = favourites.length ? favourites : visible;
    if (!list.length) return;
    const { focusedId } = selectionStore.state;
    const start = list.findIndex((asset) => asset.id === focusedId);
    uiStore.actions.present(
      list.map((asset) => asset.id),
      Math.max(0, start),
    );
  };
}
