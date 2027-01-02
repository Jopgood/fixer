import { KitSection } from "@/components/kit/kit-section";
import { KitTextCell } from "@/components/kit/kit-text-cell";
import { OptionSelect } from "@/components/option-select";
import { useKitList } from "@/hooks/use-kit-list";
import { EMPTY_STOCK, STOCK_KINDS } from "@/lib/kit";

const COLUMNS: [string, number][] = [
  ["Maker", 140],
  ["Name", 200],
  ["Type", 150],
  ["Box ISO", 80],
];

const KIND_OPTIONS = STOCK_KINDS.map((kind) => ({ value: kind, label: kind }));

/** Blank when the stock has none, which is saved as 0. */
const isoText = (iso: number) => (iso ? String(iso) : "");

export function StockList() {
  const { rows, update, remove, add } = useKitList("stocks");

  return (
    <KitSection
      title="Film stocks"
      addLabel="Add stock"
      columns={COLUMNS}
      onAdd={() => add(EMPTY_STOCK)}
      onRemove={remove}
      rows={rows.map((stock, i) => [
        <KitTextCell value={stock.maker} onSave={(maker) => update(i, { maker })} />,
        <KitTextCell value={stock.name} onSave={(name) => update(i, { name })} />,
        <OptionSelect
          value={stock.kind}
          options={KIND_OPTIONS}
          emptyLabel="—"
          onValueChange={(kind) => update(i, { kind })}
          className="h-7 w-full bg-background"
        />,
        <KitTextCell
          mono
          value={isoText(stock.iso)}
          format={(typed) => isoText(parseInt(typed))}
          onSave={(iso) => update(i, { iso: Number(iso) })}
        />,
      ])}
    />
  );
}
