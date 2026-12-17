import { useTable } from "@tanstack/react-table";

import { KitSection } from "@/components/kit/kit-section";
import { KitTable } from "@/components/kit/kit-table";
import { stockColumns } from "@/components/kit/stock-columns";
import { useKitList } from "@/hooks/use-kit-list";
import { EMPTY_STOCK } from "@/lib/kit";
import { stockTableFeatures } from "@/lib/kit-table";

/** The kit's film stocks. */
export function StockList() {
  const { rows, actions, add } = useKitList("stocks");
  const table = useTable({ features: stockTableFeatures, columns: stockColumns, data: rows, meta: actions }, () => null);

  return (
    <KitSection title="Film stocks" count={rows.length} addLabel="Add stock" onAdd={() => add(EMPTY_STOCK)}>
      <KitTable table={table} columnWidths={[140, 200, 150, 80, 32]} />
    </KitSection>
  );
}
