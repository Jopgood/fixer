import { createColumnHelper } from "@tanstack/react-table";

import { KitTextCell } from "@/components/kit/kit-text-cell";
import { RemoveRowButton } from "@/components/kit/remove-row-button";
import type { Gear } from "@/lib/api/kit";
import { gearTableFeatures } from "@/lib/kit-table";

const column = createColumnHelper<typeof gearTableFeatures, Gear>();

/** Maker · Model · Nickname · remove: the same for cameras and lenses. */
export const gearColumns = column.columns([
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
  column.accessor("model", {
    header: "Model",
    cell: ({ getValue, row, table }) => (
      <KitTextCell
        value={getValue()}
        onChange={(model) => table.options.meta?.update(row.index, { model })}
        onCommit={() => table.options.meta?.commit()}
      />
    ),
  }),
  column.accessor("nickname", {
    header: "Nickname",
    cell: ({ getValue, row, table }) => (
      <KitTextCell
        value={getValue()}
        placeholder="optional"
        onChange={(nickname) => table.options.meta?.update(row.index, { nickname })}
        onCommit={() => table.options.meta?.commit()}
      />
    ),
  }),
  column.display({
    id: "remove",
    cell: ({ row, table }) => <RemoveRowButton onRemove={() => table.options.meta?.remove(row.index)} />,
  }),
]);
