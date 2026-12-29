import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

import type { Asset } from "@/lib/api/assets";
import { nearestShown } from "@/lib/review";
import { selectionStore } from "@/stores/selection-store";

const STEPS: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

/**
 * Arrow keys move the keyboard focus between the tick boxes of a grid, in the order they're laid out,
 * and the store knows which photo has the ring that shows it.
 */
export function useTileFocus(gridRef: RefObject<HTMLElement | null>, shown: Asset[]) {
  const focusedId = useRef<number | null>(null);
  const lastShown = useRef(shown);

  useEffect(() => {
    const noteFocus = () => {
      const active = document.activeElement;
      if (active?.closest("[data-keeps-ring]")) return;
      const id = active instanceof HTMLElement ? active.dataset.tile : undefined;
      focusedId.current = id ? Number(id) : null;
      selectionStore.actions.ring(active?.matches(":focus-visible") ? focusedId.current : null);
    };
    // A key pressed after a click brings out the ring with no focus event. On the way up, so that the
    // key itself isn't taken for a decision about the photo.
    const events = ["focusin", "click", "keyup"] as const;
    for (const event of events) document.addEventListener(event, noteFocus);
    return () => {
      for (const event of events) document.removeEventListener(event, noteFocus);
      selectionStore.actions.ring(null);
    };
  }, []);

  // A photo decided under a filter, or moved to another row, takes the focus away with it.
  useLayoutEffect(() => {
    const before = lastShown.current;
    lastShown.current = shown;
    if (focusedId.current === null || document.activeElement !== document.body) return;
    const near = nearestShown(before, shown, focusedId.current);
    const tile = near && gridRef.current?.querySelector<HTMLElement>(`[data-tile="${near.id}"]`);
    if (tile) return tile.focus();
    // Scrolled out of sight.
    focusedId.current = null;
    selectionStore.actions.ring(null);
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step = STEPS[event.key];
      const grid = gridRef.current;
      if (!step || !grid || event.metaKey || event.ctrlKey || event.altKey) return;
      const tiles = [...grid.querySelectorAll<HTMLElement>("[data-tile]")];
      const at = tiles.findIndex((tile) => tile === document.activeElement);
      // The focused tile may have been decided or scrolled away, which leaves the focus nowhere.
      if (at < 0 && document.activeElement !== document.body) return;
      event.preventDefault();

      let to = tiles[at + step];
      if (at < 0) {
        const { top } = grid.getBoundingClientRect();
        to = tiles.find((tile) => tile.getBoundingClientRect().top >= top);
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const from = tiles[at]!.getBoundingClientRect();
        const ahead = tiles
          .map((tile) => ({ tile, box: tile.getBoundingClientRect() }))
          .filter(({ box }) => (box.top - from.top) * step > 1);
        const row = Math.min(...ahead.map(({ box }) => (box.top - from.top) * step));
        // A short row may have nothing straight above or below.
        to = ahead
          .filter(({ box }) => (box.top - from.top) * step <= row + 1)
          .sort((a, b) => Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left))[0]?.tile;
      }
      to?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [gridRef]);
}
