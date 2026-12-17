import { createColumnHelper } from "@tanstack/react-table";

import { KitTextCell } from "@/components/kit/kit-text-cell";
import { RemoveRowButton } from "@/components/kit/remove-row-button";
import { StockKindCell } from "@/components/kit/stock-kind-cell";
import type { Stock } from "@/lib/api/kit";
import { stockTableFeatures } from "@/lib/kit-table";

const column = createColumnHelper<typeof stockTableFeatures, Stock>();

/** Maker · Name · Type · Box ISO · remove. */
export const stockColumns = column.columns([
  column.accessor("maker", {
    header: "Maker",
    cell: ({ getValue, row, table }) => (
      <KitTextCell
        value={getValue()}
        onChange={(maker) => table.options.meta?.update(row.index, { maker })}
        onCommit={() => table.options.meta?.commit()}
      />
    ),
  }),
  column.accessor("name", {
    header: "Name",
    cell: ({ getValue, row, table }) => (
      <KitTextCell
        value={getValue()}
        onChange={(name) => table.options.meta?.update(row.index, { name })}
        onCommit={() => table.options.meta?.commit()}
      />
    ),
  }),
  column.accessor("kind", {
    header: "Type",
    cell: ({ getValue, row, table }) => (
      <StockKindCell
        value={getValue()}
        onValueChange={(kind) => {
          table.options.meta?.update(row.index, { kind });
          table.options.meta?.commit();
        }}
      />
    ),
  }),
  column.accessor("iso", {
    header: "Box ISO",
    cell: ({ getValue, row, table }) => (
      <KitTextCell
        mono
        value={getValue() ? String(getValue()) : ""}
        onChange={(iso) => table.options.meta?.update(row.index, { iso: parseInt(iso) || 0 })}
        onCommit={() => table.options.meta?.commit()}
      />
    ),
  }),
  column.display({
    id: "remove",
    cell: ({ row, table }) => <RemoveRowButton onRemove={() => table.options.meta?.remove(row.index)} />,
  }),
]);
