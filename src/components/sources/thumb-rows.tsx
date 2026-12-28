import { useState, type ReactNode } from "react";

/** A few rows of thumbnails, then a tile that opens the rest in place. */
export function ThumbRows<T>({
  items,
  columns,
  rows,
  children,
}: {
  items: T[];
  columns: number;
  rows: number;
  /** One keyed tile. */
  children: (item: T) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const room = columns * rows;
  const shown = open || items.length <= room ? items : items.slice(0, room - 1);
  const more = items.length - shown.length;

  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {shown.map(children)}
      {more > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex aspect-[3/2] items-center justify-center self-start rounded border text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {more.toLocaleString()} more
        </button>
      )}
    </div>
  );
}
