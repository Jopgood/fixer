import { useNavigate } from "@tanstack/react-router";

import { useCurrentView } from "@/hooks/use-current-view";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

/** Open a roll or collection with the cursor in its name, which the panel shows while nothing is selected. */
export function useOpenNamed() {
  const navigate = useNavigate();
  const view = useCurrentView();

  return {
    roll: async (rollId: string) => {
      if (view?.kind !== "roll" || view.rollId !== rollId) {
        await navigate({ to: "/rolls/$rollId", params: { rollId } });
      }
      selectionStore.actions.clear();
      uiStore.actions.setLoupe(false);
      uiStore.actions.requestFocus("roll-name");
    },
    collection: async (collectionId: string) => {
      if (view?.kind !== "collection" || view.collectionId !== collectionId) {
        await navigate({ to: "/collections/$collectionId", params: { collectionId } });
      }
      selectionStore.actions.clear();
      uiStore.actions.setLoupe(false);
      uiStore.actions.requestFocus("collection-name");
    },
  };
}
