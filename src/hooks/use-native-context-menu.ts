import { useEffect } from "react";

import { isSelectedText, isTextField } from "@/lib/context-menu";

/** Leaves WebKit's own menu to text fields and selected text, for spelling, copy and paste. */
export function useNativeContextMenu() {
  useEffect(() => {
    let onSelection = false;
    // WebKit selects the word under a right-click before `contextmenu`, so look before it does.
    const onPointerDown = (event: PointerEvent) => {
      onSelection = isSelectedText(event.clientX, event.clientY);
    };
    const onCapture = (event: MouseEvent) => {
      if (event.isTrusted && (isTextField(event.target) || onSelection)) event.stopPropagation();
      else if (event.isTrusted) window.getSelection()?.empty();
    };
    const onContextMenu = (event: MouseEvent) => event.preventDefault();

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("contextmenu", onCapture, true);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("contextmenu", onCapture, true);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);
}
