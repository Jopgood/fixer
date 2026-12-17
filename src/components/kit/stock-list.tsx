import { KitSection } from "@/components/kit/kit-section";
import { KitTextCell } from "@/components/kit/kit-text-cell";
import { OptionSelect } from "@/components/option-select";
import { useKitList } from "@/hooks/use-kit-list";
import { STOCK_KINDS } from "@/lib/film";
import { EMPTY_STOCK } from "@/lib/kit";

const COLUMNS: [string, number][] = [
  ["Maker", 140],
  ["Name", 200],
  ["Type", 150],
  ["Box ISO", 80],
];

const KIND_OPTIONS = STOCK_KINDS.map((kind) => ({ value: kind, label: kind }));

export function StockList() {
  const { rows, update, commit, remove, add } = useKitList("stocks");

  return (
    <KitSection
      title="Film stocks"
      addLabel="Add stock"
      columns={COLUMNS}
      onAdd={() => add(EMPTY_STOCK)}
      onRemove={remove}
      rows={rows.map((stock, i) => [
        <KitTextCell value={stock.maker} onChange={(maker) => update(i, { maker })} onCommit={commit} />,
        <KitTextCell value={stock.name} onChange={(name) => update(i, { name })} onCommit={commit} />,
        <OptionSelect
          value={stock.kind}
          options={KIND_OPTIONS}
          emptyLabel="—"
          onValueChange={(kind) => {
            update(i, { kind });
            commit();
          }}
          className="h-7 w-full bg-background"
        />,
        <KitTextCell
          mono
          value={stock.iso ? String(stock.iso) : ""}
          onChange={(iso) => update(i, { iso: parseInt(iso) || 0 })}
          onCommit={commit}
        />,
      ])}
    />
  );
}
