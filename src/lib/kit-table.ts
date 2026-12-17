import { tableFeatures } from "@tanstack/react-table";

import type { Gear, Stock } from "@/lib/api/kit";

/** What a kit table's cells can do to their row, passed as the table's `meta`. */
export type KitRowActions<TRow> = {
  /** Change the row as the person types; nothing is saved yet. */
  update: (index: number, patch: Partial<TRow>) => void;
  /** Save the kit, when a field loses focus. */
  commit: () => void;
  remove: (index: number) => void;
};

/** The kit tables use no optional features: they're edited in place, not sorted. */
export const stockTableFeatures = tableFeatures({ tableMeta: {} as KitRowActions<Stock> });
export const gearTableFeatures = tableFeatures({ tableMeta: {} as KitRowActions<Gear> });
