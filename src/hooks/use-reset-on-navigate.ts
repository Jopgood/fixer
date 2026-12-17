import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

/** Moving to another view starts afresh: nothing selected, back to the grid. */
export function useResetOnNavigate() {
  const pathname = useLocation({ select: (location) => location.pathname });

  useEffect(() => {
    selectionStore.actions.clear();
    uiStore.actions.setLoupe(false);
  }, [pathname]);
}
