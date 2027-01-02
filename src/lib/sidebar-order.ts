/** Ids in each section, top first; empty until reordered (mirrors `sidebar::SidebarOrder`). */
export type SidebarOrder = { views: string[]; savedViews: string[]; collections: string[] };

export type SidebarSection = keyof SidebarOrder;

/** `items` in the saved order. Ones it doesn't know, such as a new collection, come first. */
export function arrange<T extends { id: string }>(items: T[], saved: string[]): T[] {
  const place = new Map(saved.map((id, index) => [id, index]));
  return items.toSorted((a, b) => (place.get(a.id) ?? -1) - (place.get(b.id) ?? -1));
}

/**
 * The order to save once the row at `from` is dropped at `to`. `shown` is the section as
 * drawn; saved ids that aren't shown (Suggestions with none waiting, a collection that hasn't
 * synced yet) keep their place.
 */
export function moveItem(saved: string[], shown: string[], from: number, to: number): string[] {
  const known = new Set(saved);
  const moved = shown[from];
  const target = shown[to];
  if (moved === undefined || target === undefined) return saved;
  const order = [...shown.filter((id) => !known.has(id)), ...saved].filter((id) => id !== moved);
  order.splice(order.indexOf(target) + (to > from ? 1 : 0), 0, moved);
  return order;
}

export type RowSpan = { top: number; bottom: number };

/** Where the row at `from` would land with its middle at `middle`: past each row it has fully crossed into. */
export function dropIndex(rows: RowSpan[], from: number, middle: number): number {
  return rows.filter((row, i) => i !== from && middle > (i > from ? row.top : row.bottom)).length;
}
