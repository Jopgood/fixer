import { useHotkeys } from "@tanstack/react-hotkeys";
import { useState, type ReactNode } from "react";

import { SidebarMenu } from "@/components/ui/sidebar";
import { useSortableDrag } from "@/hooks/use-sortable-drag";
import { SHORTCUTS } from "@/lib/shortcuts";

/**
 * A sidebar section whose rows can be dragged, or moved with the keyboard, into another
 * order. `children` draws one row as a `SidebarNavItem`.
 */
export function SidebarSortableMenu<T extends { id: string; name: string }>({
  items,
  onMove,
  children,
}: {
  items: T[];
  onMove: (from: number, to: number) => void;
  children: (item: T, dragged: boolean) => ReactNode;
}) {
  const { listRef, drag, onPointerDown } = useSortableDrag(
    items.map((item) => item.id),
    onMove,
  );
  const dragged = drag && items[drag.from];
  const [announcement, setAnnouncement] = useState("");

  const moveFocused = (by: -1 | 1) => {
    const rows = [...(listRef.current?.children ?? [])];
    const from = rows.findIndex((row) => row.contains(document.activeElement));
    const to = from + by;
    const item = items[from];
    if (!item || !items[to]) return;
    onMove(from, to);
    setAnnouncement(`${item.name} moved to ${to + 1} of ${items.length}`);
  };

  useHotkeys(
    [
      { hotkey: SHORTCUTS.moveUp, callback: () => moveFocused(-1) },
      { hotkey: SHORTCUTS.moveDown, callback: () => moveFocused(1) },
    ],
    { target: listRef },
  );

  return (
    <div className="relative select-none">
      <SidebarMenu
        ref={listRef}
        data-dragging={drag ? "" : undefined}
        className="relative gap-0.5 data-dragging:*:pointer-events-none"
        onPointerDown={onPointerDown}
        onDragStart={(event) => event.preventDefault()}
      >
        {items.map((item, index) => children(item, index === drag?.from))}
      </SidebarMenu>
      {dragged && (
        <>
          <ul
            aria-hidden
            inert
            className="pointer-events-none absolute inset-x-0 top-0 z-10 rounded-md border bg-popover opacity-95 shadow-lg"
            style={{ transform: `translate(${drag.left}px, ${drag.top}px)` }}
          >
            {children(dragged, false)}
          </ul>
          <div
            className="pointer-events-none absolute inset-x-1 z-20 h-0.5 rounded-full bg-primary"
            style={{ top: drag.line }}
          />
        </>
      )}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
