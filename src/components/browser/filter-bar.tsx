import { useMemo } from "react";

import { FilterSelect } from "@/components/browser/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useRollsById } from "@/hooks/use-rolls-by-id";
import { useViewAssets } from "@/hooks/use-view-assets";
import { useCollections } from "@/lib/api/collections";
import { compactFilter, filterOptions, type Filter } from "@/lib/filters";
import { tagLabel } from "@/lib/tags";
import { cn } from "@/lib/utils";

const asOptions = (values: string[], label = (v: string) => v) =>
  values.map((value) => ({ value, label: label(value) }));

const RATING_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({
  value: String(n),
  label: `${"★".repeat(n)}${n < 5 ? " or more" : ""}`,
}));

/** ⇧F: narrow the view by stock, camera, collection, tag, rating and dates. */
export function FilterBar({ filter }: { filter: Filter }) {
  const { inView } = useViewAssets();
  const rollsById = useRollsById();
  const collections = useCollections();
  const updateSearch = useUpdateBrowseSearch();
  const options = useMemo(() => filterOptions(inView, rollsById), [inView, rollsById]);

  const set = (patch: Partial<Filter>) => void updateSearch({ filter: compactFilter({ ...filter, ...patch }) });
  const dateClass = (value: string) => cn("w-26 bg-panel font-mono dark:bg-panel", value && "border-primary");

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b px-5 py-2.5">
      <FilterSelect anyLabel="Any stock" value={filter.stock} options={asOptions(options.stocks)} onValueChange={(stock) => set({ stock })} />
      <FilterSelect anyLabel="Any camera" value={filter.camera} options={asOptions(options.cameras)} onValueChange={(camera) => set({ camera })} />
      <FilterSelect
        anyLabel="Any collection"
        value={filter.collection}
        options={collections.map((c) => ({ value: c.id, label: c.name }))}
        onValueChange={(collection) => set({ collection })}
      />
      <FilterSelect anyLabel="Any tag" value={filter.tag} options={asOptions(options.tags, tagLabel)} onValueChange={(tag) => set({ tag })} />
      <FilterSelect
        anyLabel="Any rating"
        value={filter.rating ? String(filter.rating) : ""}
        options={RATING_OPTIONS}
        onValueChange={(rating) => set({ rating: Number(rating) })}
      />
      <Input
        aria-label="From date"
        placeholder="From 2026-08"
        value={filter.from}
        onChange={(e) => set({ from: e.target.value.trim() })}
        className={dateClass(filter.from)}
      />
      <Input
        aria-label="To date"
        placeholder="to 2026-09"
        value={filter.to}
        onChange={(e) => set({ to: e.target.value.trim() })}
        className={dateClass(filter.to)}
      />
      <Button variant="link" size="xs" className="text-muted-foreground" onClick={() => void updateSearch({ filter: {} })}>
        Clear
      </Button>
    </div>
  );
}
