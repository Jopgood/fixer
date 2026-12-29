import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

import { reviewStore } from "@/stores/review-store";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

/** Moving to another view starts afresh: nothing selected, back to the grid, search put away. */
export function useResetOnNavigate() {
  const pathname = useLocation({ select: (location) => location.pathname });

  useEffect(() => {
    selectionStore.actions.clear();
    reviewStore.actions.clear();
    uiStore.actions.setLoupe(false);
    uiStore.actions.closeSearch();
    uiStore.actions.setFilterMenuOpen(false);
    uiStore.actions.editFilter(null);
  }, [pathname]);
}
