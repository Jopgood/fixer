import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { tapTrackpad } from "@/lib/api/sidebar";
import { dropIndex } from "@/lib/sidebar-order";

/** Pointer travel before a press becomes a drag rather than a click. */
const THRESHOLD = 4;
/** How far past the first and last rows the ghost can go. */
const OVERSHOOT = 10;
/** Dragging this close to the scroller's edge scrolls it. */
const SCROLL_EDGE = 32;
const SCROLL_STEP = 6;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** `top`, `left` and `line` are px within the list. */
type Drag = { from: number; to: number; top: number; left: number; line: number };

/**
 * Dragging rows into a new order within one list. Pointer events rather than HTML drag and
 * drop, which can't draw this ghost or tell us when to tap the trackpad. Put `listRef` on
 * a positioned `<ul>` whose children are the rows.
 */
export function useSortableDrag(ids: string[], onMove: (from: number, to: number) => void) {
  const listRef = useRef<HTMLUListElement>(null);
  const cancelRef = useRef<() => void>(undefined);
  const [drag, setDrag] = useState<Drag | null>(null);

  // Rows can come and go under the pointer when the vault syncs.
  const rowsKey = ids.join("\n");
  useEffect(() => () => cancelRef.current?.(), [rowsKey]);

  const onPointerDown = (event: ReactPointerEvent) => {
    const list = listRef.current;
    if (!list || event.button !== 0 || event.ctrlKey || ids.length < 2) return;
    const elements = [...list.children] as HTMLElement[];
    const from = elements.findIndex((row) => row.contains(event.target as Node));

    cancelRef.current?.();
    const scroller = list.closest<HTMLElement>("[data-sidebar=content]");
    const rows = elements.map((row) => ({ top: row.offsetTop, bottom: row.offsetTop + row.offsetHeight }));
    const row = rows[from];
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (!row || !first || !last) return;
    const height = row.bottom - row.top;
    const start = { x: event.clientX, y: event.clientY };
    const grabbedAt = start.y - list.getBoundingClientRect().top - row.top;
    const pointer = { ...start };
    const listeners = new AbortController();
    let frame = 0;
    let to = from;
    let dragging = false;

    const update = () => {
      const top = clamp(
        pointer.y - list.getBoundingClientRect().top - grabbedAt,
        first.top - OVERSHOOT,
        last.top + OVERSHOOT,
      );
      const next = dropIndex(rows, from, top + height / 2);
      if (next !== to) tapTrackpad();
      to = next;
      const slot = rows[to] ?? row;
      setDrag({
        from,
        to,
        top,
        left: clamp((pointer.x - start.x) * 0.1, -6, 6),
        line: to < from ? slot.top - 2 : slot.bottom,
      });
    };

    const scrollAtEdge = () => {
      frame = requestAnimationFrame(scrollAtEdge);
      if (!scroller) return;
      const { top, bottom } = scroller.getBoundingClientRect();
      const step =
        pointer.y < top + SCROLL_EDGE ? -SCROLL_STEP : pointer.y > bottom - SCROLL_EDGE ? SCROLL_STEP : 0;
      if (!step) return;
      // Only as far as this section, not on through the ones around it.
      const section = list.getBoundingClientRect();
      if (step < 0 ? section.top < top + SCROLL_EDGE : section.bottom > bottom - SCROLL_EDGE) {
        scroller.scrollTop += step;
      }
    };

    const end = () => {
      listeners.abort();
      cancelAnimationFrame(frame);
      cancelRef.current = undefined;
      setDrag(null);
    };
    cancelRef.current = end;

    const { signal } = listeners;
    window.addEventListener(
      "pointermove",
      (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        if (!dragging) {
          if (Math.hypot(pointer.x - start.x, pointer.y - start.y) < THRESHOLD) return;
          dragging = true;
          frame = requestAnimationFrame(scrollAtEdge);
        }
        update();
      },
      { signal },
    );
    scroller?.addEventListener("scroll", () => dragging && update(), { signal });
    window.addEventListener(
      "pointerup",
      () => {
        end();
        if (!dragging) return;
        swallowClick();
        if (to !== from) onMove(from, to);
      },
      { signal },
    );
    window.addEventListener("pointercancel", end, { signal });
    window.addEventListener("blur", end, { signal });
    window.addEventListener(
      "keydown",
      (e) => {
        if (!dragging) return;
        // No shortcut should act on a drag in progress, Escape's own included.
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key !== "Escape") return;
        end();
        window.addEventListener("pointerup", swallowClick, { once: true });
      },
      { signal, capture: true },
    );
  };

  return { listRef, drag, onPointerDown };
}

/** Letting go of a dragged link also clicks it, straight after `pointerup`. */
function swallowClick() {
  const done = new AbortController();
  window.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true, signal: done.signal },
  );
  setTimeout(() => done.abort());
}
