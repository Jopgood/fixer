import { useCallback } from "react";

import { uiStore, useUi } from "@/stores/ui-store";

export function useDetailPanel() {
  const open = useUi((s) => s.detailOpen);

  const setOpen = useCallback((next: boolean) => {
    // Fields save on blur, and a field that is hidden while focused may never get one.
    const active = document.activeElement;
    if (
      !next &&
      active instanceof HTMLElement &&
      active.closest("[data-slot=sidebar-container], [data-detail-field]")
    ) {
      active.blur();
    }
    uiStore.actions.setDetailOpen(next);
  }, []);

  return { open, setOpen, toggle: () => setOpen(!open), label: open ? "Hide details" : "Show details" };
}
