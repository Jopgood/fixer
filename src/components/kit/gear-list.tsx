import { useTable } from "@tanstack/react-table";

import { gearColumns } from "@/components/kit/gear-columns";
import { KitSection } from "@/components/kit/kit-section";
import { KitTable } from "@/components/kit/kit-table";
import { useKitList } from "@/hooks/use-kit-list";
import { EMPTY_GEAR } from "@/lib/kit";
import { gearTableFeatures } from "@/lib/kit-table";

const NAMES = {
  cameras: { title: "Cameras", addLabel: "Add camera" },
  lenses: { title: "Lenses", addLabel: "Add lens" },
};

/** The kit's cameras or lenses: the same columns for both. */
export function GearList({ list }: { list: "cameras" | "lenses" }) {
  const { rows, actions, add } = useKitList(list);
  const table = useTable({ features: gearTableFeatures, columns: gearColumns, data: rows, meta: actions }, () => null);

  return (
    <KitSection {...NAMES[list]} count={rows.length} onAdd={() => add(EMPTY_GEAR)}>
      <KitTable table={table} columnWidths={[140, 220, 160, 32]} />
    </KitSection>
  );
}
