import { createFileRoute } from "@tanstack/react-router";

import { GearList } from "@/components/kit/gear-list";
import { StockList } from "@/components/kit/stock-list";

export const Route = createFileRoute("/_vault/kit")({
  component: KitPage,
});

/** Film stocks, cameras and lenses offered when filling in a roll. */
function KitPage() {
  return (
    <div className="flex flex-1 flex-col items-start gap-2.5 overflow-y-auto px-6 py-5">
      <h1 className="text-xl font-bold">Kit</h1>
      <p className="text-[11px] text-muted-foreground">
        Film stocks, cameras and lenses offered when you fill in a roll. Saved in the vault, in
        .fixer/kit.json.
      </p>
      <StockList />
      <GearList list="cameras" />
      <GearList list="lenses" />
    </div>
  );
}
