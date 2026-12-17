import { useMemo } from "react";

import { useSelection } from "@/stores/selection-store";

import { useViewAssets } from "@/hooks/use-view-assets";

/**
 * What an edit applies to: every picked photo, or else the one in focus.
 * Only photos still on screen count, so a filter can't hide what you change.
 */
export function useEditTargets() {
  const { visible } = useViewAssets();
  const focusedId = useSelection((s) => s.focusedId);
  const pickedIds = useSelection((s) => s.pickedIds);

  return useMemo(() => {
    const focused = visible.find((asset) => asset.id === focusedId) ?? null;
    const picked = pickedIds.size > 1 ? visible.filter((asset) => pickedIds.has(asset.id)) : [];
    const many = picked.length > 1;
    const targets = many ? picked : focused ? [focused] : [];
    return { focused, many, targets, ids: targets.map((asset) => asset.id) };
  }, [visible, focusedId, pickedIds]);
}
