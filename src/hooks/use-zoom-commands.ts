import type { KeyCommand } from "@/lib/commands";
import { SHORTCUTS } from "@/lib/shortcuts";
import { isZoomed, MAX_SCALE, ZOOM_STEP } from "@/lib/zoom";
import { uiStore, useUi } from "@/stores/ui-store";

/** Zoom by keyboard, for the loupe and Present mode; `enabled` while a photo is shown large. */
export function useZoomCommands(
  enabled: boolean,
): [zoomIn: KeyCommand, zoomOut: KeyCommand, zoomToFit: KeyCommand] {
  const zoom = useUi((s) => s.zoom);
  const zoomed = isZoomed(zoom);

  return [
    {
      label: "Zoom in",
      shortcut: SHORTCUTS.zoomIn,
      run: () => uiStore.actions.zoomBy(ZOOM_STEP),
      enabled: enabled && zoom.scale < MAX_SCALE,
    },
    {
      label: "Zoom out",
      shortcut: SHORTCUTS.zoomOut,
      run: () => uiStore.actions.zoomBy(1 / ZOOM_STEP),
      enabled: enabled && zoomed,
    },
    {
      label: "Zoom to fit",
      shortcut: SHORTCUTS.zoomToFit,
      run: uiStore.actions.resetZoom,
      enabled: enabled && zoomed,
    },
  ];
}
