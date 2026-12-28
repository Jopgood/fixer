import { useEditAssets, type AssetEdit } from "@/lib/api/assets";
import { useReviewSuggestions, type SuggestionPick } from "@/lib/api/suggestions";

import { useEditTargets } from "@/hooks/use-edit-targets";

/** Edits to the selected photos, shared by the panel, the keys and the command menu. */
export function useSelectionActions() {
  const { targets, ids } = useEditTargets();
  const editAssets = useEditAssets();
  const reviewSuggestions = useReviewSuggestions();

  /** Rejects if the change wasn't saved. */
  const save = (change: AssetEdit) => editAssets.mutateAsync({ ids, edit: change });
  const edit = (change: AssetEdit) => {
    if (ids.length) editAssets.mutate({ ids, edit: change });
  };
  const allFavourite = targets.length > 0 && targets.every((asset) => asset.favorite);

  return {
    edit,
    save,
    allFavourite,
    toggleFavourite: () => edit({ kind: "favorite", value: !allFavourite }),
    rate: (value: number) => edit({ kind: "rating", value }),
    hasSuggestions: targets.some((asset) => asset.suggestions.length > 0),
    review: (accept: boolean, pick?: SuggestionPick) => {
      const waiting = targets.filter((asset) => asset.suggestions.length).map((asset) => asset.id);
      if (waiting.length) reviewSuggestions.mutate({ ids: waiting, accept, pick });
    },
  };
}
