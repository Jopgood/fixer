import { useHotkeys } from "@tanstack/react-hotkeys";

import type { Asset } from "@/lib/api/assets";
import { selectionStore, useSelection } from "@/stores/selection-store";
import { useUi } from "@/stores/ui-store";

/**
 * Arrow keys move the focus through the grid, a row at a time up and down.
 * In the loupe there are no rows, so up and down move like left and right.
 */
export function useGridNavigation({
  assets,
  columns,
  scrollToRow,
}: {
  assets: Asset[];
  columns: number;
  scrollToRow: (row: number) => void;
}) {
  const focusedId = useSelection((s) => s.focusedId);
  const loupe = useUi((s) => s.loupe);
  const rowStep = loupe ? 1 : columns;

  const move = (delta: number) => {
    const current = assets.findIndex((asset) => asset.id === focusedId);
    // From nothing selected, any arrow lands on the first photo.
    const from = current < 0 ? -delta : current;
    const next = Math.min(assets.length - 1, Math.max(0, from + delta));
    const asset = assets[next];
    if (!asset) return;
    selectionStore.actions.focus(asset.id);
    scrollToRow(Math.floor(next / columns));
  };

  const options = { enabled: assets.length > 0 };
  useHotkeys([
    { hotkey: "ArrowLeft", callback: () => move(-1), options },
    { hotkey: "ArrowRight", callback: () => move(1), options },
    { hotkey: "ArrowUp", callback: () => move(-rowStep), options },
    { hotkey: "ArrowDown", callback: () => move(rowStep), options },
  ]);
}
