import { useEffect, type RefObject } from "react";

const STEPS: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

/**
 * Arrow keys move the keyboard focus between the tick boxes of a grid, in the order they're laid out.
 * The grid has `data-keyboard` while that's how it's being moved around: a browser counts any key
 * pressed after a click as a reason to show the focus, which would look like a tick left behind.
 */
export function useTileFocus(gridRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onPointerDown = () => gridRef.current?.removeAttribute("data-keyboard");
    const onKeyDown = (event: KeyboardEvent) => {
      const step = STEPS[event.key];
      const grid = gridRef.current;
      if (event.key === "Tab") grid?.setAttribute("data-keyboard", "");
      if (!step || !grid || event.metaKey || event.ctrlKey || event.altKey) return;
      const tiles = [...grid.querySelectorAll<HTMLElement>("[data-tile]")];
      const at = tiles.findIndex((tile) => tile === document.activeElement);
      // The focused tile may have been decided or scrolled away, which leaves the focus nowhere.
      if (at < 0 && document.activeElement !== document.body) return;
      event.preventDefault();
      grid.setAttribute("data-keyboard", "");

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
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [gridRef]);
}
