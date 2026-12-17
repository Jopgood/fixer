import { useEffect, type RefObject } from "react";

import { uiStore, useUi, type FocusTarget } from "@/stores/ui-store";

/** Focus and select this field when a shortcut or command asks for `target`. */
export function useFocusRequest(
  target: FocusTarget | undefined,
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
) {
  const requested = useUi((s) => target !== undefined && s.focusRequest === target);

  useEffect(() => {
    if (!requested || !ref.current) return;
    ref.current.focus();
    ref.current.select();
    uiStore.actions.clearFocusRequest();
  }, [requested, ref]);
}
