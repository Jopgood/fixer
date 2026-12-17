import { useEditAssets, type Asset, type AssetEdit } from "@/lib/api/assets";
import { useReviewSuggestions } from "@/lib/api/suggestions";
import type { SuggestionPick } from "@/lib/asset-edits";

import { useEditTargets } from "@/hooks/use-edit-targets";

/** Edits to the selected photos, shared by the panel, the keys and the command menu. */
export function useSelectionActions() {
  const { targets, ids } = useEditTargets();
  const editAssets = useEditAssets();
  const reviewSuggestions = useReviewSuggestions();

  const edit = (change: AssetEdit) => {
    if (ids.length) editAssets.mutate({ ids, edit: change });
  };
  const allFavourite = targets.length > 0 && targets.every((asset) => asset.favorite);

  return {
    edit,
    allFavourite,
    toggleFavourite: () => edit({ kind: "favorite", value: !allFavourite }),
    rate: (value: number) => edit({ kind: "rating", value }),
    hasSuggestions: targets.some((asset) => asset.suggestions.length > 0),
    /** Accept or reject waiting suggestions on the selection, or on `among`. */
    review: (accept: boolean, pick?: SuggestionPick, among: Asset[] = targets) => {
      const waiting = among.filter((asset) => asset.suggestions.length).map((asset) => asset.id);
      if (waiting.length) reviewSuggestions.mutate({ ids: waiting, accept, pick });
    },
  };
}
